import { picture } from "@/lib/card";
import { getResult } from "@/lib/store";

export const GET = async (req: Request, { params }: { params: Promise<{ id: string }> }) => picture(await getResult((await params).id), req);
