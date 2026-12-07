import { Container } from '@/components/layout/primitives';
import { ProductGridSkeleton, Skeleton } from '@/components/ui';

export default function Loading() {
  return (
    <Container className="section-y space-y-8" >
      <Skeleton className="h-8 w-64" />
      <ProductGridSkeleton />
    </Container>
  );
}
