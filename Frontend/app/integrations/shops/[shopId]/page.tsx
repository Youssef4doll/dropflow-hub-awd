import ShopDetail from "@/components/m2/ShopDetail";

export const metadata = { title: "Boutique | Intégrations DropFlow Hub" };

export default function ShopPage({ params }: { params: { shopId: string } }) {
  return <ShopDetail shopId={params.shopId} />;
}
