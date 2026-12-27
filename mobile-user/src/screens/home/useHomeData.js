// Home.jsx's data effects: category rail, landing config (explore icons, settings,
// gourmet), hero banners and the filtered restaurant list. A module-level cache keeps
// the last result per zone, as the web's homePageCache did, so returning to the tab is instant.
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import useLatest from "../../hooks/useLatest";
import {
  getHeroBanners,
  getMenuByRestaurantId,
  getPublicCategories,
  getPublicExploreIcons,
  getPublicGourmetRestaurants,
  getPublicLandingSettings,
  getRestaurants,
} from "../../api";
import {
  FOOD_FALLBACK_IMAGES,
  buildRestaurantParams,
  categoriesFromMenus,
  isDefaultFilterState,
  normalizeImageUrl,
  recalcDistances,
  roundCoord,
  sortRestaurantsForDisplay,
  transformRestaurant,
} from "./homeUtils";
import { KEYS, store } from "../../storage";

const homePageCache = {
  effectiveZoneId: null,
  lat: null,
  lng: null,
  landingExploreMore: null,
  landingExploreFetched: false,
  exploreMoreHeading: null,
  recommendedRestaurantIds: null,
  under250PriceLimit: null,
  mealsUnder: null,
  recommendedRestaurantsFromSettings: null,
  festBannerImages: null,
  festBanner: null,
  heroBannerImages: null,
  heroBannersData: null,
  heroBannersFetched: false,
  gourmetRestaurants: null,
  showGourmet: true,
  restaurantsData: null,
};

export const EMPTY_FILTERS = { activeFilters: new Set(), sortBy: null, selectedCuisine: null };

async function fetchCategories(zoneId) {
  const data = await getPublicCategories(zoneId || null);
  const list = data?.categories || (Array.isArray(data) ? data : []);
  return Array.isArray(list)
    ? list.map((cat, idx) => ({
        id: String(cat?.id || cat?._id || cat?.slug || idx),
        name: cat?.name || "",
        slug:
          cat?.slug ||
          String(cat?.name || "")
            .toLowerCase()
            .replace(/\s+/g, "-"),
        image:
          normalizeImageUrl(cat?.image || cat?.imageUrl) || FOOD_FALLBACK_IMAGES[idx % FOOD_FALLBACK_IMAGES.length],
        type: cat?.type || "",
      }))
    : [];
}

export function useHomeCategories({ zoneId, zoneLoading }) {
  const [realCategories, setRealCategories] = useState([]);
  const [loadingRealCategories, setLoadingRealCategories] = useState(true);
  const seqRef = useRef(0);

  useEffect(() => {
    if (zoneLoading) return undefined;
    const seq = ++seqRef.current;
    setLoadingRealCategories(true);
    fetchCategories(zoneId)
      .then((categories) => {
        if (seq === seqRef.current) setRealCategories(categories);
      })
      .catch(() => {
        if (seq === seqRef.current) setRealCategories([]);
      })
      .finally(() => {
        if (seq === seqRef.current) setLoadingRealCategories(false);
      });
    return () => {
      seqRef.current += 1;
    };
  }, [zoneId, zoneLoading]);

  // Pull-to-refresh: fetch again, keeping the current rail on screen (and on failure).
  const zoneRef = useLatest({ zoneId, zoneLoading });
  const refresh = useCallback(async () => {
    if (zoneRef.current.zoneLoading) return;
    const seq = ++seqRef.current;
    try {
      const categories = await fetchCategories(zoneRef.current.zoneId);
      if (seq === seqRef.current) setRealCategories(categories);
    } catch {
      // keep what is shown
    } finally {
      if (seq === seqRef.current) setLoadingRealCategories(false);
    }
  }, [zoneRef]);

  return { realCategories, loadingRealCategories, refresh };
}

export function useLandingConfig({ zoneId, zoneLoading }) {
  const [state, setState] = useState(() => ({
    landingExploreMore: homePageCache.landingExploreMore || [],
    exploreMoreHeading: homePageCache.exploreMoreHeading || "Explore More",
    recommendedRestaurantIds: homePageCache.recommendedRestaurantIds || [],
    under250PriceLimit: homePageCache.under250PriceLimit || 250,
    mealsUnderConfig: homePageCache.mealsUnder || null,
    recommendedRestaurantsFromSettings: homePageCache.recommendedRestaurantsFromSettings || [],
    festBannerImages: homePageCache.festBannerImages ?? [],
    festBanner: homePageCache.festBanner ?? null,
    // false until the server or the saved copy gives the fest banner config; FestBanner
    // hides its photos/text meanwhile, so the built-in stock photos never flash first.
    festBannerReady: !!homePageCache.landingExploreFetched,
    gourmetRestaurants: homePageCache.gourmetRestaurants || [],
    showGourmetSection: homePageCache.showGourmet ?? true,
  }));
  const [loadingLandingConfig, setLoadingLandingConfig] = useState(() => !homePageCache.landingExploreFetched);

  // First Home of this app start: paint the fest banner from the copy saved last time
  // (AsyncStorage answers in milliseconds), unless the server has already answered.
  useEffect(() => {
    if (homePageCache.landingExploreFetched) return undefined;
    let cancelled = false;
    store.get(KEYS.festBanner).then((saved) => {
      if (cancelled || !saved || typeof saved !== "object" || !("v" in saved)) return;
      setState((prev) => (prev.festBannerReady ? prev : { ...prev, festBanner: saved.v ?? null, festBannerReady: true }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const seqRef = useRef(0);

  useEffect(() => {
    if (zoneLoading) return undefined;
    if (homePageCache.landingExploreFetched && homePageCache.effectiveZoneId === zoneId) {
      setLoadingLandingConfig(false);
      return undefined;
    }
    const seq = ++seqRef.current;
    const cancelledNow = () => seq !== seqRef.current;
    setLoadingLandingConfig(true);
    fetchLanding(zoneId)
      .then(({ next, settingsData }) => {
        if (cancelledNow()) return;
        setState(next);
        saveLanding(next, settingsData, zoneId);
      })
      .catch(() => {
        if (!cancelledNow()) {
          setState((prev) => ({
            ...prev,
            landingExploreMore: [],
            exploreMoreHeading: "Explore More",
            recommendedRestaurantsFromSettings: [],
            festBannerImages: [],
            festBannerReady: true,
            gourmetRestaurants: [],
            showGourmetSection: true,
          }));
        }
        homePageCache.landingExploreFetched = true;
        homePageCache.effectiveZoneId = zoneId;
      })
      .finally(() => {
        if (!cancelledNow()) setLoadingLandingConfig(false);
      });
    return () => {
      seqRef.current += 1;
    };
  }, [zoneId, zoneLoading]);

  // Pull-to-refresh: skip the cache, keep the current sections on screen while loading.
  const zoneRef = useLatest({ zoneId, zoneLoading });
  const refresh = useCallback(async () => {
    const { zoneId: zid, zoneLoading: zl } = zoneRef.current;
    if (zl) return;
    const seq = ++seqRef.current;
    try {
      const { next, settingsData } = await fetchLanding(zid, { strict: true });
      if (seq !== seqRef.current) return;
      setState(next);
      saveLanding(next, settingsData, zid);
    } catch {
      // keep what is shown
    } finally {
      if (seq === seqRef.current) setLoadingLandingConfig(false);
    }
  }, [zoneRef]);

  return { ...state, loadingLandingConfig, refresh };
}

// strict (pull-to-refresh): a failed call rejects, so the caller keeps what is shown instead of
// replacing it with empty defaults.
async function fetchLanding(zoneId, { strict = false } = {}) {
  const orElse = (promise, fallback) => (strict ? promise : promise.catch(() => fallback));
  const [exploreData, settings, gourmetData] = await Promise.all([
    orElse(getPublicExploreIcons(zoneId), {}),
    orElse(getPublicLandingSettings(zoneId), {}),
    orElse(getPublicGourmetRestaurants(zoneId), []),
  ]);
  const items = Array.isArray(exploreData?.items) ? exploreData.items : Array.isArray(exploreData) ? exploreData : [];
  const exploreMoreData = items.map((it) => ({ ...it, imageUrl: it.imageUrl || it.iconUrl, label: it.label || it.name }));
  const settingsData = settings || {};
  const next = {
    landingExploreMore: exploreMoreData,
    exploreMoreHeading: settingsData.exploreMoreHeading || "Explore More",
    recommendedRestaurantIds: settingsData.recommendedRestaurantIds || [],
    under250PriceLimit: Number(settingsData.under250PriceLimit) || 250,
    mealsUnderConfig: settingsData.mealsUnder || null,
    recommendedRestaurantsFromSettings: settingsData.recommendedRestaurants || [],
    festBannerImages: Array.isArray(settingsData.festBannerImages) ? settingsData.festBannerImages : [],
    festBanner: settingsData.festBanner && typeof settingsData.festBanner === "object" ? settingsData.festBanner : null,
    festBannerReady: true,
    gourmetRestaurants: Array.isArray(gourmetData) ? gourmetData : [],
    showGourmetSection: settingsData.showGourmet ?? true,
  };
  return { next, settingsData };
}

function saveLanding(next, settingsData, zoneId) {
  // Save only a real answer (a failed settings call resolves to {}), for the next app start.
  if (Object.keys(settingsData).length > 0) store.set(KEYS.festBanner, { v: next.festBanner });
  Object.assign(homePageCache, {
    landingExploreMore: next.landingExploreMore,
    exploreMoreHeading: next.exploreMoreHeading,
    recommendedRestaurantIds: next.recommendedRestaurantIds,
    under250PriceLimit: next.under250PriceLimit,
    mealsUnder: next.mealsUnderConfig,
    recommendedRestaurantsFromSettings: next.recommendedRestaurantsFromSettings,
    festBannerImages: next.festBannerImages,
    festBanner: next.festBanner,
    gourmetRestaurants: next.gourmetRestaurants,
    showGourmet: next.showGourmetSection,
    landingExploreFetched: true,
    effectiveZoneId: zoneId,
  });
}

export function useHeroBanners({ zoneId, zoneLoading }) {
  const [heroBannerImages, setHeroBannerImages] = useState(() => homePageCache.heroBannerImages ?? []);
  const [heroBannersData, setHeroBannersData] = useState(() => homePageCache.heroBannersData ?? []);
  const [loadingBanners, setLoadingBanners] = useState(() => !homePageCache.heroBannersFetched);
  const seqRef = useRef(0);

  const applyBanners = useCallback((response, zid) => {
    const data = response?.data;
    const list = Array.isArray(data?.banners) ? data.banners : Array.isArray(data) ? data : [];
    const images = list.map((b) => (b && typeof b.imageUrl === "string" ? b.imageUrl : "")).filter(Boolean);
    setHeroBannerImages(images);
    setHeroBannersData(list);
    Object.assign(homePageCache, {
      heroBannerImages: images,
      heroBannersData: list,
      heroBannersFetched: true,
      effectiveZoneId: zid,
    });
  }, []);

  useEffect(() => {
    if (zoneLoading) return undefined;
    if (homePageCache.heroBannersFetched && homePageCache.effectiveZoneId === zoneId) {
      setLoadingBanners(false);
      return undefined;
    }
    const seq = ++seqRef.current;
    const cancelledNow = () => seq !== seqRef.current;
    setLoadingBanners(true);
    getHeroBanners(zoneId)
      .then((response) => {
        if (cancelledNow()) return;
        applyBanners(response, zoneId);
      })
      .catch(() => {
        if (cancelledNow()) return;
        setHeroBannerImages([]);
        setHeroBannersData([]);
        Object.assign(homePageCache, {
          heroBannerImages: [],
          heroBannersData: [],
          heroBannersFetched: true,
          effectiveZoneId: zoneId,
        });
      })
      .finally(() => {
        if (!cancelledNow()) setLoadingBanners(false);
      });
    return () => {
      seqRef.current += 1;
    };
  }, [zoneId, zoneLoading, applyBanners]);

  // Pull-to-refresh: skip the cache, keep the current banners on screen (and on failure).
  const zoneRef = useLatest({ zoneId, zoneLoading });
  const refresh = useCallback(async () => {
    const { zoneId: zid, zoneLoading: zl } = zoneRef.current;
    if (zl) return;
    const seq = ++seqRef.current;
    try {
      const response = await getHeroBanners(zid);
      if (seq === seqRef.current) applyBanners(response, zid);
    } catch {
      // keep what is shown
    } finally {
      if (seq === seqRef.current) setLoadingBanners(false);
    }
  }, [zoneRef, applyBanners]);

  return { heroBannerImages, heroBannersData, loadingBanners, refresh };
}

export function useHomeRestaurants({ location, zoneId, zoneLoading }) {
  const [restaurantsData, setRestaurantsData] = useState(() => homePageCache.restaurantsData || []);
  const [loadingRestaurants, setLoadingRestaurants] = useState(() => !homePageCache.restaurantsData);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [isLoadingFilterResults, setIsLoadingFilterResults] = useState(false);
  const requestSeqRef = useRef(0);

  const lat = location?.latitude !== undefined ? location.latitude : location?.lat;
  const lng = location?.longitude !== undefined ? location.longitude : location?.lng;
  const city = location?.city;

  const fetchRestaurants = useCallback(
    // force: skip the cache (pull-to-refresh). silent: no skeleton, and a failed reload keeps the list.
    async (filters = {}, { force = false, silent = false } = {}) => {
      const isDefaultFetch = isDefaultFilterState(filters);
      if (isDefaultFetch && zoneLoading) return;
      if (!zoneId && !city) {
        setLoadingRestaurants(false);
        setRestaurantsData([]);
        return;
      }
      const isLocationSame = homePageCache.lat === roundCoord(lat) && homePageCache.lng === roundCoord(lng);
      if (
        !force &&
        isDefaultFetch &&
        homePageCache.restaurantsData &&
        homePageCache.restaurantsData.length > 0 &&
        homePageCache.effectiveZoneId === zoneId &&
        isLocationSame
      ) {
        setLoadingRestaurants(false);
        return;
      }

      const requestSeq = ++requestSeqRef.current;
      try {
        if (!silent) setLoadingRestaurants(true);
        const params = buildRestaurantParams(filters, { lat, lng, zoneId });
        const response = await getRestaurants(params, { noCache: true });
        if (requestSeq !== requestSeqRef.current) return;
        const restaurantsArray = response?.success ? response?.data?.restaurants : null;
        if (!restaurantsArray) {
          if (!silent) setRestaurantsData([]);
          return;
        }
        if (restaurantsArray.length === 0) {
          setRestaurantsData([]);
          return;
        }
        const transformed = restaurantsArray.map((r) => transformRestaurant(r, lat, lng));
        startTransition(() => {
          const finalSorted = sortRestaurantsForDisplay(transformed, filters.sortBy, Boolean(lat && lng));
          setRestaurantsData(finalSorted);
          if (isDefaultFetch) {
            Object.assign(homePageCache, {
              restaurantsData: finalSorted,
              effectiveZoneId: zoneId,
              lat: roundCoord(lat),
              lng: roundCoord(lng),
            });
          }
        });
      } catch {
        if (!silent && requestSeq === requestSeqRef.current) setRestaurantsData([]);
      } finally {
        if (requestSeq === requestSeqRef.current) setLoadingRestaurants(false);
      }
    },
    [lat, lng, city, zoneId, zoneLoading],
  );

  const applyFiltersAndRefetch = useCallback(
    async (nextActiveFilters, nextSortBy, nextSelectedCuisine) => {
      const next = {
        activeFilters: new Set(nextActiveFilters),
        sortBy: nextSortBy,
        selectedCuisine: nextSelectedCuisine,
      };
      setAppliedFilters(next);
      setIsLoadingFilterResults(true);
      try {
        await fetchRestaurants(next);
      } finally {
        setIsLoadingFilterResults(false);
      }
    },
    [fetchRestaurants],
  );

  useEffect(() => {
    fetchRestaurants(appliedFilters);
  }, [appliedFilters, fetchRestaurants]);

  const appliedFiltersRef = useLatest(appliedFilters);
  const refresh = useCallback(
    () => fetchRestaurants(appliedFiltersRef.current, { force: true, silent: true }),
    [fetchRestaurants, appliedFiltersRef],
  );

  const sortByRef = useLatest(appliedFilters.sortBy);
  useEffect(() => {
    if (!location?.latitude || !location?.longitude) return;
    setRestaurantsData((prev) => recalcDistances(prev, location.latitude, location.longitude, sortByRef.current));
  }, [location?.latitude, location?.longitude, sortByRef]);

  return { restaurantsData, loadingRestaurants, isLoadingFilterResults, applyFiltersAndRefetch, refresh };
}

// Category rail fallback: the union of menu sections, fetched only when admin categories are empty.
export function useMenuCategories({ restaurantsData, realCategoriesCount }) {
  const [menuCategories, setMenuCategories] = useState([]);
  const [loadingMenuCategories, setLoadingMenuCategories] = useState(false);
  const seqRef = useRef(0);
  const cacheRef = useRef(new Map());

  const idsKey = useMemo(() => {
    if (!Array.isArray(restaurantsData) || restaurantsData.length === 0) return "";
    return restaurantsData
      .map((r) => String(r?.restaurantId || r?.id || "").trim())
      .filter(Boolean)
      .sort()
      .join(",");
  }, [restaurantsData]);

  useEffect(() => {
    const ids = idsKey ? idsKey.split(",").filter(Boolean) : [];
    const requestSeq = ++seqRef.current;
    if (!idsKey || realCategoriesCount !== 0) {
      setMenuCategories([]);
      setLoadingMenuCategories(false);
      return;
    }
    setLoadingMenuCategories(true);
    (async () => {
      try {
        const cache = cacheRef.current;
        const menus = [];
        for (let index = 0; index < ids.length; index += 4) {
          const batch = await Promise.all(
            ids.slice(index, index + 4).map(async (id) => {
              if (cache.has(id)) return cache.get(id);
              try {
                const res = await getMenuByRestaurantId(id);
                const menu = res?.data?.menu || null;
                cache.set(id, menu);
                return menu;
              } catch {
                cache.set(id, null);
                return null;
              }
            }),
          );
          if (requestSeq !== seqRef.current) return;
          menus.push(...batch);
        }
        if (requestSeq !== seqRef.current) return;
        setMenuCategories(categoriesFromMenus(menus));
      } finally {
        if (requestSeq === seqRef.current) setLoadingMenuCategories(false);
      }
    })();
  }, [idsKey, realCategoriesCount]);

  return { menuCategories, loadingMenuCategories };
}
