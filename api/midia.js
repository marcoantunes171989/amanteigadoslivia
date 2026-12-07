import { getPool, logDatabaseError } from './catalogo.js';
import { handlePublicMidia } from '../backend/src/admin-http.js';

export default async function handler(request, response) {
  await handlePublicMidia(request, response, { getPool, logDatabaseError });
}
