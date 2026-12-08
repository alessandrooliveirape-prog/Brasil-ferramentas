import { handlePixVerifyUnlock } from '../_pixEngine.js';
export default async function handler(req: any, res: any) {
  return handlePixVerifyUnlock(req, res);
}
