import { useSyncExternalStore } from 'react'
import { getConnected, subscribeConnected } from './tokendance'

export function useTokenWallet(): boolean {
  return useSyncExternalStore(subscribeConnected, getConnected, getConnected)
}
