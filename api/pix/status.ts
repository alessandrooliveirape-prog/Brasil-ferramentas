import { handlePixStatus } from '../_pixEngine';
export default async function handler(req: any, res: any) {
  return handlePixStatus(req, res);
}
