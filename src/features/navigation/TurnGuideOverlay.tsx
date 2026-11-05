import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Line, Path } from 'react-native-svg'
import { colors } from '@/constants/colors'
import { radius, spacing } from '@/constants/spacing'
import { typography } from '@/constants/typography'
import type { TurnCue } from '@/services/navigation/guidance-model'
import { formatDistance } from '@/utils/route'

type TurnGuideOverlayProps = {
  cue: TurnCue | null
  loading?: boolean
}

function bendOf(cue: TurnCue | null): number {
  if (!cue) return 0
  switch (cue.kind) {
    case 'slight-left':
      return -0.45
    case 'left':
      return -0.8
    case 'sharp-left':
      return -1
    case 'slight-right':
      return 0.45
    case 'right':
      return 0.8
    case 'sharp-right':
      return 1
    case 'u-turn':
      return cue.relativeBearing < 0 ? -1 : 1
    default: {
      const bearing = Math.max(-40, Math.min(40, cue.relativeBearing))
      return bearing / 70
    }
  }
}

function Chevron({
  x,
  y,
  size,
  bend,
}: {
  x: number
  y: number
  size: number
  bend: number
}) {
  const lean = bend * size * 0.55
  const path = `M ${x - size} ${y + size * 0.42} L ${x + lean} ${y - size * 0.42} L ${x + size} ${y + size * 0.42}`
  return (
    <>
      <Path
        d={path}
        fill="none"
        stroke="rgba(12, 18, 16, 0.55)"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d={path}
        fill="none"
        stroke={colors.text.inverse}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  )
}

export function TurnGuideOverlay({ cue, loading = false }: TurnGuideOverlayProps) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const width = box.width
  const height = box.height
  const bend = bendOf(cue)
  const roadTop = height * 0.46
  const roadBottom = height * 0.97
  const horizonHalf = width * 0.13
  const groundHalf = width * 0.42

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(event) => {
        const next = event.nativeEvent.layout
        if (next.width !== width || next.height !== height) {
          setBox({ width: next.width, height: next.height })
        }
      }}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Line
            x1={width / 2 - horizonHalf}
            y1={roadTop}
            x2={width / 2 - groundHalf}
            y2={roadBottom}
            stroke="rgba(12, 18, 16, 0.45)"
            strokeWidth={5}
          />
          <Line
            x1={width / 2 + horizonHalf}
            y1={roadTop}
            x2={width / 2 + groundHalf}
            y2={roadBottom}
            stroke="rgba(12, 18, 16, 0.45)"
            strokeWidth={5}
          />
          <Line
            x1={width / 2 - horizonHalf}
            y1={roadTop}
            x2={width / 2 - groundHalf}
            y2={roadBottom}
            stroke="rgba(255,255,255,0.92)"
            strokeWidth={2}
          />
          <Line
            x1={width / 2 + horizonHalf}
            y1={roadTop}
            x2={width / 2 + groundHalf}
            y2={roadBottom}
            stroke="rgba(255,255,255,0.92)"
            strokeWidth={2}
          />
          {[0, 1, 2].map((index) => {
            const progress = index / 2
            const y = roadBottom - (roadBottom - roadTop) * (0.22 + progress * 0.55)
            const shift = bend * width * (0.05 + progress * 0.14)
            const size = width * (0.085 - progress * 0.022)
            return (
              <Chevron
                key={index}
                x={width / 2 + shift}
                y={y}
                size={size}
                bend={bend}
              />
            )
          })}
        </Svg>
      ) : null}

      <View style={styles.banner}>
        <Text style={styles.message} numberOfLines={1}>
          {cue?.message ?? (loading ? 'Reading the route' : 'Follow the road')}
        </Text>
        {cue ? <Text style={styles.distance}>{formatDistance(cue.distanceMeters)}</Text> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    minHeight: 44,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: 'rgba(12, 18, 16, 0.72)',
  },
  message: {
    flex: 1,
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.md,
  },
  distance: {
    color: colors.text.inverse,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: typography.size.md,
  },
})
