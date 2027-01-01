import { validBranch } from '../../../lib/branch-name';
import { compareBranch } from '../../../lib/actions/merge.actions';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (typeof input?.id !== 'string' || !validBranch(input.branch) ||
      !input.choices || typeof input.choices !== 'object' || Array.isArray(input.choices) ||
      Object.entries(input.choices).some(([key, side]) =>
        !/^\d+-\d+$/.test(key) || (side !== 'main' && side !== 'draft'))) {
    return new Response(null, { status: 400, headers });
  }
  try {
    const review = await compareBranch(input.id, input.branch, input.choices);
    return Response.json(review, { headers });
  } catch (error) {
    if (error instanceof Error && ['Forbidden', 'Unknown branch', 'Inactive branch'].includes(error.message)) {
      return new Response(null, { status: 403, headers });
    }
    return new Response(null, { status: 503, headers });
  }
}
