import { useState } from 'react'

const FAVORITES_KEY = 'sru_favorites'

export type FavoriteItem = {
  type: 'paper' | 'subject' | 'resource'
  id: string
  addedAt: string
}

export function loadFavorites(): FavoriteItem[] {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]')
  } catch {
    return []
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<FavoriteItem[]>(loadFavorites)

  const toggle = (type: FavoriteItem['type'], id: string) => {
    setFavorites(prev => {
      const exists = prev.find(f => f.type === type && f.id === id)
      const next = exists
        ? prev.filter(f => !(f.type === type && f.id === id))
        : [...prev, { type, id, addedAt: new Date().toISOString() }]
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      return next
    })
  }

  const isFav = (type: FavoriteItem['type'], id: string) =>
    favorites.some(f => f.type === type && f.id === id)

  return { favorites, toggle, isFav }
}
