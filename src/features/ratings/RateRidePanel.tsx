import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { StarRating } from '@/components/ui/StarRating';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { colors } from '@/constants/colors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useSubmitRating, useUpdateRating } from '@/hooks/use-ratings';
import type { RateRideParams } from '@/types/ratings';
import { RATING_EDIT_WINDOW_DAYS } from '@/types/ratings';
import { firstName } from '@/utils/rides';
import { isValidRatingScore, ratingScoreLabel } from '@/utils/ratings';

type RateRidePanelProps = {
  params: RateRideParams;
};

/**
 * Rate (or edit) the other participant of a completed ride. Only reachable
 * after completion; the database enforces the rest (participation, one rating
 * per ride, bounded edit window).
 */
export function RateRidePanel({ params }: RateRidePanelProps) {
  const navigation = useNavigation();
  const submit = useSubmitRating();
  const update = useUpdateRating();
  const [score, setScore] = useState(params.currentScore ?? 0);
  const [comment, setComment] = useState(params.currentComment ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const isEditing = Boolean(params.ratingId);
  const saving = submit.isPending || update.isPending;

  const title = isEditing
    ? `Update your rating with ${firstName(params.rateeName)}`
    : `Rate your trip with ${firstName(params.rateeName)}`;

  const handleSubmit = async () => {
    setError(null);
    if (!isValidRatingScore(score)) {
      setError('Pick a star rating between 1 and 5.');
      return;
    }
    try {
      if (isEditing) {
        await update.mutateAsync({ ratingId: params.ratingId!, score, comment });
      } else {
        await submit.mutateAsync({
          rideId: params.rideId,
          rateeId: params.rateeId,
          score,
          comment,
        });
      }
      setSubmitted(true);
      navigation.goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your rating. Try again.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.subtitle}>
        {params.isDriver ? 'How was this passenger?' : 'How was this driver?'} · {params.rideLabel}
      </Text>

      <Card>
        <Text style={styles.label}>Your rating</Text>
        <View style={styles.stars}>
          <StarRating value={score} onChange={setScore} size={40} />
          {score > 0 ? <Text style={styles.scoreLabel}>{ratingScoreLabel(score)}</Text> : null}
        </View>

        <Input
          label="Comment (optional)"
          value={comment}
          onChangeText={setComment}
          placeholder="What stood out about the trip?"
          multiline
          numberOfLines={4}
          maxLength={1000}
          containerStyle={styles.comment}
        />

        <Text style={styles.hint}>
          Ratings help the pilot community pick trustworthy trips. You can edit this rating for{' '}
          {RATING_EDIT_WINDOW_DAYS} days, then it is locked.
        </Text>

        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        {submitted ? <Text style={styles.success}>Rating saved.</Text> : null}

        <Button
          label={isEditing ? 'Save changes' : 'Submit rating'}
          fullWidth
          loading={saving}
          onPress={() => void handleSubmit()}
          style={styles.submit}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
  },
  title: {
    fontFamily: typography.fontFamily.display,
    fontSize: typography.size['2xl'],
    color: colors.text.primary,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.md,
    color: colors.text.secondary,
    lineHeight: typography.size.md * typography.lineHeight.normal,
  },
  label: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.text.secondary,
  },
  stars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  scoreLabel: {
    fontFamily: typography.fontFamily.sansSemiBold,
    fontSize: typography.size.md,
    color: colors.brand.primary,
  },
  comment: {
    marginTop: spacing.lg,
  },
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: typography.size.xs,
    color: colors.text.tertiary,
    marginTop: spacing.sm,
    lineHeight: typography.size.xs * typography.lineHeight.normal,
  },
  error: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.error,
    marginTop: spacing.md,
  },
  success: {
    fontFamily: typography.fontFamily.sansMedium,
    fontSize: typography.size.sm,
    color: colors.state.success,
    marginTop: spacing.md,
  },
  submit: {
    marginTop: spacing.lg,
  },
});
