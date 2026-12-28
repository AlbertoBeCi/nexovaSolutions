import { Badge } from "../../_components/ui";

export function StockIndicator({ stock }: { stock: number }) {
  // Umbrales acordados: 0 agotado/sin existencias, 1–5 bajo, >5 disponible.
  if (stock === 0) {
    return (
      <Badge tone="danger" mono>
        Sin existencias · {stock}
      </Badge>
    );
  }

  if (stock <= 5) {
    return (
      <Badge tone="warning" mono>
        Existencias bajas · {stock}
      </Badge>
    );
  }

  return (
    <Badge tone="success" mono>
      Disponible · {stock}
    </Badge>
  );
}
