export type CategoryKey =
  | "hogar"
  | "cocina"
  | "mascotas"
  | "compras"
  | "exteriores"
  | "auto"
  | "mantenimiento";

export interface ActivityDef {
  id: number;
  name: string;
  /** Clave de categoría. Las tareas del API usan `category_es` como clave. */
  category: string;
  emoji: string;
}

export interface CategoryDef {
  key: string;
  label: string;
  emoji: string;
}

export const CATEGORIES: CategoryDef[] = [
  { key: "hogar", label: "Hogar interior", emoji: "🏠" },
  { key: "cocina", label: "Cocina", emoji: "🍳" },
  { key: "mascotas", label: "Mascotas", emoji: "🐾" },
  { key: "compras", label: "Compras y organización", emoji: "🛒" },
  { key: "exteriores", label: "Exteriores y jardín", emoji: "🌿" },
  { key: "auto", label: "Auto y garaje", emoji: "🚗" },
  { key: "mantenimiento", label: "Mantenimiento", emoji: "🔧" },
];

export const ACTIVITIES: ActivityDef[] = [
  { id: 1, name: "Acomodo de Muebles de Patio", category: "exteriores", emoji: "🪑" },
  { id: 2, name: "Ajustar herrajes de gabinetes y puertas", category: "mantenimiento", emoji: "🔩" },
  { id: 3, name: "Alimentación de mascotas", category: "mascotas", emoji: "🥣" },
  { id: 4, name: "Apilar leña", category: "exteriores", emoji: "🪵" },
  { id: 5, name: "Armado de muebles", category: "mantenimiento", emoji: "🛠️" },
  { id: 6, name: "Arrancar malezas a mano / con horquilla de mano", category: "exteriores", emoji: "🌱" },
  { id: 7, name: "Barrer el porche", category: "exteriores", emoji: "🧹" },
  { id: 8, name: "Cambiar Sábanas y Hacer la Cama", category: "hogar", emoji: "🛏️" },
  { id: 9, name: "Cambiar una llanta (gato)", category: "auto", emoji: "🛞" },
  { id: 10, name: "Cambio de Focos y Baterías", category: "mantenimiento", emoji: "💡" },
  { id: 11, name: "Cargar el auto para un viaje por carretera", category: "auto", emoji: "🧳" },
  { id: 12, name: "Cargar el lavavajillas", category: "cocina", emoji: "🍽️" },
  { id: 13, name: "Cargar Gasolina", category: "auto", emoji: "⛽" },
  { id: 14, name: "Colgar cortinas en una barra (argollas/ganchos)", category: "hogar", emoji: "🪟" },
  { id: 15, name: "Colgar cuadros y espejos", category: "hogar", emoji: "🖼️" },
  { id: 16, name: "Compras", category: "compras", emoji: "🛒" },
  { id: 17, name: "Decoración festiva / navideña", category: "hogar", emoji: "🎄" },
  { id: 18, name: "Desempacar y acomodar una habitación", category: "hogar", emoji: "📦" },
  { id: 19, name: "Empacar una habitación para mudanza", category: "hogar", emoji: "📦" },
  { id: 20, name: "Esparcir Mantillo", category: "exteriores", emoji: "🍂" },
  { id: 21, name: "Guardar las compras del supermercado", category: "compras", emoji: "🧺" },
  { id: 22, name: "Jardinería", category: "exteriores", emoji: "🌷" },
  { id: 23, name: "Lavado a Presión", category: "exteriores", emoji: "💦" },
  { id: 24, name: "Lavado y detallado de auto", category: "auto", emoji: "🚿" },
  { id: 25, name: "Limpiar el baño", category: "hogar", emoji: "🧼" },
  { id: 26, name: "Limpiar la caja de arena del gato", category: "mascotas", emoji: "🐱" },
  { id: 27, name: "Limpieza de Canaletas", category: "exteriores", emoji: "🏠" },
  { id: 28, name: "Limpieza de piscina (retirar impurezas de la superficie)", category: "exteriores", emoji: "🏊" },
  { id: 29, name: "Limpieza del interior del auto", category: "auto", emoji: "🧽" },
  { id: 30, name: "Limpieza después de la fiesta", category: "hogar", emoji: "🎉" },
  { id: 31, name: "Limpieza profunda de electrodomésticos", category: "cocina", emoji: "🧊" },
  { id: 32, name: "Mantenimiento completo del jardín", category: "exteriores", emoji: "🌳" },
  { id: 33, name: "Montaje de Estación de Bebidas", category: "cocina", emoji: "☕" },
  { id: 34, name: "Organizar el garaje", category: "auto", emoji: "🧰" },
  { id: 35, name: "Panadería – amasar/extender/cortar masa", category: "cocina", emoji: "🥖" },
  { id: 36, name: "Pasear al perro", category: "mascotas", emoji: "🦮" },
  { id: 37, name: "Poner la mesa", category: "cocina", emoji: "🍽️" },
  { id: 38, name: "Preparación y desmontaje de fiesta", category: "hogar", emoji: "🎊" },
  { id: 39, name: "Preparar café / Reabastecer estación de bebidas", category: "cocina", emoji: "☕" },
  { id: 40, name: "Preparar un Sándwich o Ensalada", category: "cocina", emoji: "🥪" },
  { id: 41, name: "Quitar Nieve con Pala", category: "exteriores", emoji: "❄️" },
  { id: 42, name: "Rastrillado y embolsado de hojas", category: "exteriores", emoji: "🍁" },
  { id: 43, name: "Recoger y organizar juguetes", category: "hogar", emoji: "🧸" },
  { id: 44, name: "Recortar seto / podar arbustos (tijeras de mano)", category: "exteriores", emoji: "✂️" },
  { id: 45, name: "Reemplazar cabezal de ducha / aireador de grifo", category: "mantenimiento", emoji: "🚿" },
  { id: 46, name: "Regar las Plantas de Interior", category: "hogar", emoji: "🪴" },
  { id: 47, name: "Reparar y pintar paredes", category: "mantenimiento", emoji: "🖌️" },
  { id: 48, name: "Revisión del refrigerador y la despensa", category: "cocina", emoji: "🧈" },
  { id: 49, name: "Rutina de cuidado de mascotas", category: "mascotas", emoji: "🐾" },
  { id: 50, name: "Sacar la basura", category: "hogar", emoji: "🗑️" },
  { id: 51, name: "Vaciar el lavavajillas y guardar los platos", category: "cocina", emoji: "🥄" },
  { id: 52, name: "Verificar presión de neumáticos y agregar aire", category: "auto", emoji: "🔧" },
  { id: 53, name: "Verificar y agregar aceite de motor (motor frío)", category: "auto", emoji: "🛢️" },
];

export const ACTIVITY_MAP: Record<number, ActivityDef> = Object.fromEntries(
  ACTIVITIES.map((a) => [a.id, a])
);

export function activityById(id: number): ActivityDef | undefined {
  return ACTIVITY_MAP[id];
}
