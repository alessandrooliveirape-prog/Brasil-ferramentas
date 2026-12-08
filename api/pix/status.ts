import { handlePixStatus } from '../_pixEngine.js';
export default async function handler(req: any, res: any) {
  return handlePixStatus(req, res);
}
