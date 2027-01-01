import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ChoreAssignment } from '../../types/domain';
import { welcomeColors } from '../welcome/welcomeTokens';

interface TodaysTasksCardProps {
  assignments: ChoreAssignment[];
  currentUserId: string;
  onPressTask: (assignment: ChoreAssignment) => void;
  onViewAllTasks: () => void;
}

function formatDueLabel(dueAt: string): string {
  const dueMs = Date.parse(dueAt);
  if (!Number.isFinite(dueMs)) return 'Scheduled';
  const due = new Date(dueMs);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueStart = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round(
    (dueStart.getTime() - todayStart.getTime()) / (24 * 3600 * 1000),
  );
  if (diffDays === 0) return 'Due: Today';
  if (diffDays === 1) return 'Due: Tomorrow';
  if (diffDays === -1) return 'Due: Yesterday';
  return `Due: ${due.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`;
}

export function TodaysTasksCard({
  assignments,
  currentUserId,
  onPressTask,
  onViewAllTasks,
}: TodaysTasksCardProps) {
  // Strictly show ONLY the authenticated user's own assigned chores
  const myTasks = assignments.filter((a) => a.assigneeId === currentUserId);
  const pendingCount = myTasks.filter((a) => a.status !== 'completed').length;
  const previewTasks = myTasks.slice(0, 4);

  return (
    <View style={styles.sectionCard}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.cardTitle}>Today's tasks</Text>
          <Text style={styles.subtitle}>
            {pendingCount === 0
              ? 'All your chores are complete'
              : `${pendingCount} pending task${pendingCount === 1 ? '' : 's'}`}
          </Text>
        </View>
        <TouchableOpacity onPress={onViewAllTasks} activeOpacity={0.75}>
          <Text style={styles.linkText}>View all tasks</Text>
        </TouchableOpacity>
      </View>

      {previewTasks.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons
            name="checkmark-done-circle-outline"
            size={28}
            color={welcomeColors.teal}
          />
          <Text style={styles.emptyText}>
            You have no chores assigned right now.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {previewTasks.map((task) => {
            const isCompleted = task.status === 'completed';
            const isOverdue = task.status === 'overdue';
            const statusLabel = isCompleted
              ? 'Completed'
              : isOverdue
                ? 'Overdue'
                : task.status === 'in_progress'
                  ? 'In Progress'
                  : 'Pending';

            const badgeBg = isCompleted
              ? '#DDF4F0'
              : isOverdue
                ? '#FEECEB'
                : '#E8F1FB';
            const badgeFg = isCompleted
              ? '#0F6D60'
              : isOverdue
                ? '#B42318'
                : '#1D5B9E';

            return (
              <TouchableOpacity
                key={task.id}
                activeOpacity={0.85}
                onPress={() => onPressTask(task)}
                style={styles.innerTaskCard}
              >
                <View style={styles.taskLeft}>
                  <Text
                    style={[
                      styles.taskTitle,
                      isCompleted && styles.taskTitleDone,
                    ]}
                    numberOfLines={1}
                  >
                    {task.chore?.title ?? 'Assigned chore'}
                  </Text>
                  <View style={styles.dueRow}>
                    <Ionicons
                      name="time-outline"
                      size={14}
                      color={welcomeColors.secondaryText}
                    />
                    <Text style={styles.dueText}>
                      {formatDueLabel(task.dueAt)}
                    </Text>
                    <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.statusText, { color: badgeFg }]}>
                        {statusLabel}
                      </Text>
                    </View>
                  </View>
                </View>

                <View
                  style={[
                    styles.rightIconBox,
                    {
                      backgroundColor: isCompleted
                        ? welcomeColors.lightTeal
                        : welcomeColors.softBlue,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      isCompleted
                        ? 'checkmark-circle'
                        : isOverdue
                          ? 'alert-circle-outline'
                          : 'sparkles-outline'
                    }
                    size={24}
                    color={isCompleted ? welcomeColors.teal : welcomeColors.navy}
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: '#E6F3F1',
    borderRadius: 28,
    padding: 16,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
    gap: 8,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  subtitle: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  emptyBox: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    alignItems: 'center',
    paddingVertical: 18,
    gap: 6,
  },
  emptyText: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
  },
  list: {
    gap: 10,
  },
  innerTaskCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  taskLeft: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 6,
  },
  taskTitleDone: {
    textDecorationLine: 'line-through',
    color: welcomeColors.secondaryText,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  dueText: {
    fontSize: 12.5,
    color: welcomeColors.secondaryText,
    fontWeight: '500',
    marginRight: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  rightIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
