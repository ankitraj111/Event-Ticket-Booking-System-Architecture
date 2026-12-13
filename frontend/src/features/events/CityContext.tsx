import { useState, type ReactNode } from "react";
import { CityContext } from "./cityContextValue";

export function CityProvider({ children }: { children: ReactNode }) {
  const [selectedCity, setSelectedCity] = useState("");
  const [navQuery, setNavQuery] = useState("");

  return (
    <CityContext.Provider value={{ selectedCity, setSelectedCity, navQuery, setNavQuery }}>
      {children}
    </CityContext.Provider>
  );
}
