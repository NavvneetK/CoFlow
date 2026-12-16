import { liveblocks } from "@/lib/liveblocks";
import { getUserColor } from "@/lib/utils";
import { currentUser } from "@clerk/nextjs/server";

const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };

export async function POST() {
  try {
    const user = await currentUser();
    const email = user?.emailAddresses[0]?.emailAddress;
    if (!user || !email) {
      return Response.json({ error: 'Sign in to collaborate.' }, { status: 401, headers });
    }
    const { id, firstName, lastName, imageUrl } = user;
    const { status, body } = await liveblocks.identifyUser(
      { userId: email, groupIds: [] },
      { userInfo: {
        id, email, avatar: imageUrl, color: getUserColor(id),
        name: [firstName, lastName].filter(Boolean).join(' ') || 'Unknown User',
      } },
    );
    if (status === 200) return new Response(body, { status, headers });
    console.error('Liveblocks identity request failed', status);
  } catch {
    console.error('Unable to reach the collaboration authentication service');
  }
  return Response.json({ error: 'Collaboration temporarily unavailable.' }, { status: 503, headers });
}
