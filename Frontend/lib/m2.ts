/**
 * Client de l'API de M2 — Integration Service (voir Backend/m2-integration-service/README.md).
 * Les appels passent par /api/m2/** (route Next.js) qui ajoute le jeton Keycloak côté serveur et les relaie à la Gateway.
 */

export type Platform = "SHOPIFY" | "WOOCOMMERCE";
export type OrderStatus = "RECEIVED" | "IMPORTED" | "REJECTED" | "QUARANTINED";
export type LogType =
  | "SHOP_CONNECTED"
  | "WEBHOOK_RECEIVED"
  | "WEBHOOK_DUPLICATE"
  | "SIGNATURE_REJECTED"
  | "ORDER_IMPORTED"
  | "ORDER_REJECTED"
  | "ORDER_QUARANTINED"
  | "SYNC_REQUESTED";

export interface Shop {
  id: string;
  name: string;
  platform: Platform;
  domain: string;
  active: boolean;
  webhookUrl: string;
  signatureHeader: string;
  createdAt: string;
}

export interface ShopConnected {
  shop: Shop;
  webhookSecret: string;
}

export interface OrderLine {
  sku: string;
  title: string | null;
  quantity: number;
  unitPrice: number | null;
}

export interface NormalizedOrder {
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  currency: string | null;
  totalAmount: number | null;
  cashOnDelivery: boolean;
  lines: OrderLine[];
  importedAt: string;
}

export interface ReceivedOrder {
  id: string;
  shopId: string;
  externalOrderId: string;
  status: OrderStatus;
  failureReason: string | null;
  attempts: number;
  receivedAt: string;
  processedAt: string | null;
  normalized: NormalizedOrder | null;
}

export interface ReceivedOrderDetail {
  order: ReceivedOrder;
  rawPayload: unknown;
}

export interface IntegrationLog {
  createdAt: string;
  type: LogType;
  shopId: string | null;
  rawOrderId: string | null;
  message: string | null;
}

export interface SyncResult {
  shopId: string;
  replayed: number;
}

export class M2Error extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Appel JSON de l'API M2. Les erreurs RFC 7807 (title / detail) deviennent des M2Error lisibles. */
export async function m2<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/m2/${path.replace(/^\//, "")}`, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = parseBody(await res.text());
  if (!res.ok) {
    const problem = (typeof body === "object" && body ? body : {}) as { title?: string; detail?: string; error?: string };
    throw new M2Error(res.status, problem.detail || problem.title || problem.error || `HTTP ${res.status}`);
  }
  return body as T;
}

export interface WebhookResponse {
  status: number;
  body: unknown;
}

/** Envoie un webhook déjà signé et renvoie la réponse brute, succès ou non (c'est ce qu'on veut montrer). */
export async function sendWebhook(shopId: string, body: string, signatureHeader: string, signature: string): Promise<WebhookResponse> {
  const res = await fetch(`/api/m2/webhooks/${shopId}/orders`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", [signatureHeader]: signature },
    body,
  });
  return { status: res.status, body: parseBody(await res.text()) };
}

/** Base64(HMAC-SHA256(corps, secret)) — exactement ce que calculent Shopify et WooCommerce. */
export async function signBase64(body: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  let binary = "";
  signature.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary);
}

// ---- Secret de webhook : montré une seule fois par M2 ; on le garde pour l'onglet seulement (sessionStorage) ----
const secretKey = (shopId: string) => `m2:secret:${shopId}`;

export function rememberSecret(shopId: string, secret: string) {
  try {
    sessionStorage.setItem(secretKey(shopId), secret);
  } catch {
    /* stockage indisponible : le secret reste à saisir à la main */
  }
}

export function recallSecret(shopId: string): string {
  try {
    return sessionStorage.getItem(secretKey(shopId)) ?? "";
  } catch {
    return "";
  }
}

// ---- Exemples de webhooks (mêmes SKU que le catalogue de démonstration) ----
export interface SampleLine {
  sku: string;
  title: string;
  quantity: number;
  price: number;
}

export const SAMPLE_PRESETS: { id: string; label: string; hint: string; lines: SampleLine[] }[] = [
  {
    id: "valid",
    label: "Commande valide",
    hint: "2 articles en stock → IMPORTED",
    lines: [
      { sku: "DW-TSHIRT-NOIR-M", title: "T-shirt DropFlow noir — M", quantity: 2, price: 29 },
      { sku: "DW-HOODIE-GRIS-L", title: "Hoodie DropFlow gris — L", quantity: 1, price: 59 },
    ],
  },
  {
    id: "soldout",
    label: "Article épuisé",
    hint: "stock 0 chez M1 → REJECTED",
    lines: [{ sku: "DW-CASQUETTE-NOIR", title: "Casquette DropFlow noire", quantity: 1, price: 25 }],
  },
  {
    id: "unknown",
    label: "SKU inconnu",
    hint: "absent de M1 → REJECTED",
    lines: [{ sku: "XX-INCONNU-01", title: "Produit inexistant", quantity: 1, price: 10 }],
  },
];

/** Construit le JSON d'une commande au format réel de la plateforme (Shopify « orders/create », WooCommerce « order.created »). */
export function buildSample(platform: Platform, lines: SampleLine[]): string {
  const id = Date.now() * 10 + Math.floor(Math.random() * 10);
  const total = lines.reduce((sum, l) => sum + l.quantity * l.price, 0);
  if (platform === "SHOPIFY") {
    return JSON.stringify(
      {
        id,
        name: `#${String(id).slice(-4)}`,
        email: "amine.bensalah@example.com",
        currency: "TND",
        total_price: total.toFixed(3),
        payment_gateway_names: ["Cash on Delivery (COD)"],
        customer: { first_name: "Amine", last_name: "Ben Salah", phone: "+21622123456" },
        shipping_address: {
          name: "Amine Ben Salah",
          address1: "12 rue de Marseille",
          city: "Tunis",
          zip: "1000",
          phone: "+21622123456",
        },
        line_items: lines.map((l, i) => ({ id: i + 1, sku: l.sku, title: l.title, quantity: l.quantity, price: l.price.toFixed(3) })),
      },
      null,
      2
    );
  }
  return JSON.stringify(
    {
      id,
      number: String(id),
      status: "processing",
      currency: "TND",
      total: total.toFixed(3),
      payment_method: "cod",
      billing: {
        first_name: "Sarra",
        last_name: "Trabelsi",
        email: "sarra.trabelsi@example.com",
        phone: "+21698765432",
        address_1: "Avenue Habib Bourguiba",
        city: "Sousse",
        postcode: "4000",
      },
      shipping: { first_name: "Sarra", last_name: "Trabelsi", address_1: "Avenue Habib Bourguiba", city: "Sousse", postcode: "4000", phone: "" },
      line_items: lines.map((l, i) => ({ id: i + 1, name: l.title, sku: l.sku, quantity: l.quantity, price: l.price })),
    },
    null,
    2
  );
}
