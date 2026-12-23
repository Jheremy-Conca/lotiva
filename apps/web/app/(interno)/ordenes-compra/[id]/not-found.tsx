import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Vacio } from '../../../componentes/marco';

export default function OrdenNoEncontrada() {
  return (
    <Vacio titulo="Esa orden de compra no existe en esta empresa">
      <p className="mb-3">Puede que el enlace esté mal o que pertenezca a otra empresa.</p>
      <Button variant="outline" asChild>
        <Link href="/ordenes-compra">Volver a órdenes de compra</Link>
      </Button>
    </Vacio>
  );
}
