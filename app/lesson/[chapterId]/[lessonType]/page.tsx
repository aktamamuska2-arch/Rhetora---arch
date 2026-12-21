import { LessonPlayerView } from '@/components/views/LessonPlayerView';
import type { LessonType } from '@/lib/rhetora/types';

const VALID_LESSON_TYPES = new Set<LessonType>([
  'discover',
  'guided_practice',
  'mixed_drills',
  'mastery_challenge',
]);

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ chapterId: string; lessonType: string }>;
  searchParams: Promise<{ groupId?: string; passageId?: string }>;
}) {
  const [{ chapterId, lessonType }, sp] = await Promise.all([params, searchParams]);
  const resolvedType: LessonType = VALID_LESSON_TYPES.has(lessonType as LessonType)
    ? (lessonType as LessonType)
    : 'guided_practice';

  return (
    <LessonPlayerView
      chapterId={chapterId}
      lessonType={resolvedType}
      preferredGroupId={sp.groupId}
      preferredPassageId={sp.passageId}
    />
  );
}
