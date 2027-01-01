import { notFound } from 'next/navigation';
import BranchReview from '@/components/editor/BranchReview';
import { validBranch } from '@/lib/branch-name';
import { compareBranch } from '@/lib/actions/merge.actions';

export const metadata = { title: 'Compare changes · CoFlow' };

export default async function ComparePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ branch?: string | string[] }>;
}) {
  const { id } = await params;
  const { branch } = await searchParams;
  if (!validBranch(branch)) notFound();
  const initial = await compareBranch(id, branch).catch(() => null);
  return <BranchReview id={id} branch={branch} initial={initial} />;
}
