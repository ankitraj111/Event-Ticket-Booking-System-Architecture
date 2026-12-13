import { createContext } from "react";

export interface CityContextValue {
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  navQuery: string;
  setNavQuery: (query: string) => void;
}

export const CityContext = createContext<CityContextValue | null>(null);
