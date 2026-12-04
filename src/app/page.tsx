import Home from "../ui/Home";
import { getCurrentUser } from "../../lib/auth";

export default async function Page() {
  const user = await getCurrentUser().catch(() => null);
  return <Home accountName={user?.name ?? ""} />;
}
