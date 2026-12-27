import { picture } from "@/lib/card";
import { getGroup } from "@/lib/party";

export const GET = async (req: Request, { params }: { params: Promise<{ id: string }> }) => picture(await getGroup((await params).id), req);
