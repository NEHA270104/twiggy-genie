export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export type City = (typeof CITIES)[number];

export const DIETS = [
  { value: "veg", label: "Veg", badge: "🟢 Veg" },
  { value: "jain", label: "Jain", badge: "🟡 Jain" },
  { value: "eggetarian", label: "Eggetarian", badge: "🥚 Eggetarian" },
  { value: "nonveg", label: "Non-veg", badge: "🍗 Non-veg" },
] as const;

export type Diet = (typeof DIETS)[number]["value"];

export const ALLERGENS = [
  { value: "dairy", label: "Dairy" },
  { value: "gluten", label: "Gluten" },
  { value: "soy", label: "Soy" },
  { value: "peanut", label: "Peanut" },
  { value: "tree_nut", label: "Tree nut" },
  { value: "egg", label: "Egg" },
  { value: "shellfish", label: "Shellfish" },
] as const;

export type Allergen = (typeof ALLERGENS)[number]["value"];

export interface UserProfile {
  id: string;
  name: string | null;
  email: string | null;
  city: string;
  address: string | null;
  diet: Diet;
  allergens: string[];
  budget: number;
}

export interface CartItem {
  dish_id: string;
  name: string;
  quantity: number;
  price: number;
  line_total: number;
}

export interface CartData {
  restaurant: {
    id: string;
    name: string;
    is_open: boolean;
  } | null;
  items: CartItem[];
  subtotal: number;
  total: number;
  budget: number;
  over_budget: boolean;
}

export const ORDER_STEPS = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStatus = (typeof ORDER_STEPS)[number] | "CANCELLED";

export interface OrderItem {
  dishId?: string;
  name: string;
  quantity: number;
  price: number;
}

export interface OrderData {
  order_id: string;
  restaurant: {
    id?: string;
    name: string;
  };
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  minutes_remaining: number;
  eta_min: number;
  placed_at: string;
  can_cancel: boolean;
}

export interface OrderPreviewOutput {
  confirmation_id: string;
  expires_at?: string;
  restaurant?: {
    id?: string;
    name?: string;
  };
  items?: Array<{
    dish_id?: string;
    name: string;
    quantity: number;
    price?: number;
    line_total?: number;
  }>;
  total: number;
  eta_min: number;
  delivery_address?: string;
  budget?: number;
  over_budget?: boolean;
  requires_high_value_ack?: boolean;
  next_step?: string;
}

export interface SpeechRecognitionEventLike extends Event {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
      };
    };
  };
}

export interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: Event & { error?: string }) => void) | null;
  onend: ((ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;
