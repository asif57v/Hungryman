import path from 'path';
import { fileURLToPath } from 'url';

// Uploads always go to <Backend>/uploads. Fixed on purpose: not configurable from .env or the admin panel.
const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const UPLOAD_ROOT = path.join(BACKEND_ROOT, 'uploads');

export const defaultUploadRoot = () => UPLOAD_ROOT;

export const resolveUploadRoot = () => UPLOAD_ROOT;
