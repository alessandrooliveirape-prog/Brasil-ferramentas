import { handlePixVerifyUnlock } from '../_pixEngine';
export default async function handler(req: any, res: any) {
  return handlePixVerifyUnlock(req, res);
}
