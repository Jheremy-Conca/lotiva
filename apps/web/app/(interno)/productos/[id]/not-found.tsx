import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Vacio } from '../../../componentes/marco';

export default function ProductoNoEncontrado() {
  return (
    <Vacio titulo="Ese producto no existe en esta empresa">
      <p className="mb-3">Puede que el enlace esté mal o que pertenezca a otra empresa.</p>
      <Button variant="outline" asChild>
        <Link href="/productos">Volver a productos</Link>
      </Button>
    </Vacio>
  );
}
