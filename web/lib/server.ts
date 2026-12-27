import { cookies } from "next/headers";
import { userByToken } from "./store";

export const viewer = async () => userByToken((await cookies()).get("td")?.value);
