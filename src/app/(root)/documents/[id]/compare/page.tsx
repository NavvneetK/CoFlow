import { notFound } from 'next/navigation';
import BranchReview from '@/components/editor/BranchReview';
import { validBranch } from '@/lib/branch-name';

export const metadata = { title: 'Compare changes · CoFlow' };

export default async function ComparePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ branch?: string | string[] }>;
}) {
  const { id } = await params;
  const { branch } = await searchParams;
  if (!validBranch(branch)) notFound();
  return <BranchReview key={id + ':' + branch} id={id} branch={branch} />;
}
