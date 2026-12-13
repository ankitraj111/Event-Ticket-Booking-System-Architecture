import { useContext } from "react";
import { CityContext, type CityContextValue } from "./cityContextValue";

export function useCityFilter(): CityContextValue {
  const ctx = useContext(CityContext);
  if (!ctx) {
    return {
      selectedCity: "",
      setSelectedCity: () => undefined,
      navQuery: "",
      setNavQuery: () => undefined,
    };
  }
  return ctx;
}
