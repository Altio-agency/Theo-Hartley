import { Suspense } from 'react';
import { GalleryAdmin } from '@/components/admin/Admin';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GalleryAdmin />
    </Suspense>
  );
}
