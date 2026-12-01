import { Star } from 'lucide-react'
import { useFavorites, type FavoriteItem } from '@/lib/favorites'

export function FavoriteButton({ type, id }: { type: FavoriteItem['type']; id: string }) {
  const { toggle, isFav } = useFavorites()
  const active = isFav(type, id)
  return (
    <button
      className="btn btn-ghost btn-icon"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(type, id) }}
      title={active ? 'Remove from favorites' : 'Add to favorites'}
      style={{ color: active ? '#f59e0b' : 'var(--text-subtle)' }}
      aria-label={active ? 'Remove favorite' : 'Add favorite'}
    >
      <Star size={16} fill={active ? '#f59e0b' : 'none'} />
    </button>
  )
}
