import { handlePixCreate } from '../_pixEngine.js';
export default async function handler(req: any, res: any) {
  return handlePixCreate(req, res);
}
