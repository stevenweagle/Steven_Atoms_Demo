import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'

type Props = {
  enabled: boolean
}

export function FestiveDecor({ enabled }: Props) {
  const location = useLocation()
  const showCorners = location.pathname === '/'

  const flakes = useMemo(
    () =>
      Array.from({ length: enabled ? 28 : 0 }).map((_, index) => ({
        id: index,
        left: `${(index * 17) % 100}%`,
        delay: `${(index % 10) * 0.45}s`,
        duration: `${9 + (index % 7)}s`,
        size: `${10 + (index % 10)}px`,
      })),
    [enabled],
  )

  if (!enabled) return null

  return (
    <>
      <div className="xmas-garland" aria-hidden />
      <div className="xmas-decor" aria-hidden>
        {flakes.map((flake) => (
          <span
            key={flake.id}
            className="xmas-flake"
            style={{
              left: flake.left,
              animationDelay: flake.delay,
              animationDuration: flake.duration,
              width: flake.size,
              height: flake.size,
            }}
          />
        ))}
      </div>
      {showCorners ? (
        <>
          <img className="xmas-corner tl" src="/assets/christmas/stickers/sticker-wreath.jpg" alt="" />
          <img className="xmas-corner tr" src="/assets/christmas/stickers/sticker-tree.jpg" alt="" />
          <img className="xmas-corner bl" src="/assets/christmas/stickers/sticker-candy.jpg" alt="" />
          <img className="xmas-corner br" src="/assets/christmas/stickers/sticker-star-glow.jpg" alt="" />
        </>
      ) : null}
    </>
  )
}
