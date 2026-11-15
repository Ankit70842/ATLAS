import type { ReactNode } from 'react'
import { WeatherContext, useWeatherState } from './useWeather'
export function WeatherProvider({ children }: { children: ReactNode }) {
  const value = useWeatherState()
  return (
    <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>
  )
}
