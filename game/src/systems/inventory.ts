export type Ingredient = "salt" | "ash" | "moss" | "amber";
export type Resin = "resin_light" | "resin_slow" | "resin_ward";

export const INGREDIENTS: readonly Ingredient[] = ["salt", "ash", "moss", "amber"];
export const RESINS: readonly Resin[] = ["resin_light", "resin_slow", "resin_ward"];

export interface Recipe {
  resin: Resin;
  a: Ingredient;
  b: Ingredient;
}

export const RECIPES: readonly Recipe[] = [
  { resin: "resin_light", a: "salt", b: "amber" },
  { resin: "resin_slow", a: "ash", b: "moss" },
  { resin: "resin_ward", a: "salt", b: "ash" },
];

export function recipeFor(a: Ingredient, b: Ingredient): Recipe | undefined {
  return RECIPES.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
}

export function recipeOf(resin: Resin): Recipe {
  return RECIPES.find((r) => r.resin === resin) as Recipe;
}

export class Inventory {
  ingredients: Record<Ingredient, number> = { salt: 3, ash: 2, moss: 1, amber: 1 };
  resins: Record<Resin, number> = { resin_light: 0, resin_slow: 0, resin_ward: 0 };

  add(i: Ingredient, n = 1): void {
    this.ingredients[i] += n;
  }

  canBrew(r: Recipe): boolean {
    if (r.a === r.b) return this.ingredients[r.a] >= 2;
    return this.ingredients[r.a] >= 1 && this.ingredients[r.b] >= 1;
  }

  /** Consomme les ingrédients et ajoute 1 résine. */
  brew(r: Recipe): boolean {
    if (!this.canBrew(r)) return false;
    this.ingredients[r.a] -= 1;
    this.ingredients[r.b] -= 1;
    this.resins[r.resin] += 1;
    return true;
  }

  useResin(r: Resin): boolean {
    if (this.resins[r] < 1) return false;
    this.resins[r] -= 1;
    return true;
  }
}
