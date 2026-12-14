import type { components } from '@/api/schema.gen'

/**
 * The console's own copy of the OMS 2.21 notification types: their group, when each is sent and
 * the words it is sent with. The settings response carries none of this, so it is kept here and
 * nowhere else. W7.1 reads the wording from OMS 2.22 and removes this file.
 */

export type NotificationType = NonNullable<components['schemas']['NotificationResponse']['type']>
export type NotificationGroup = NonNullable<components['schemas']['NotificationResponse']['group']>

export interface NotificationWording {
  group: NotificationGroup
  /** What it is, in words. */
  label: string
  /** One plain line on when it is sent. */
  when: string
  title: string
  body: string
}

/** The three groups as the member sees them, in the order they are shown. */
export const NOTIFICATION_GROUPS: { group: NotificationGroup; title: string }[] = [
  { group: 'ORDER_UPDATES', title: 'Order updates' },
  { group: 'REMINDERS', title: 'Reminders' },
  { group: 'REWARDS_AND_OFFERS', title: 'Rewards and offers' },
]

export const NOTIFICATION_WORDING: Record<NotificationType, NotificationWording> = {
  ORDER_CONFIRMED: {
    group: 'ORDER_UPDATES',
    label: 'Order confirmed',
    when: 'When an order is confirmed.',
    title: 'Order confirmed',
    body: "We've got your order {orderNumber}.",
  },
  ORDER_SHIPPED: {
    group: 'ORDER_UPDATES',
    label: 'Order shipped',
    when: 'When an order is shipped.',
    title: 'Your order is on its way',
    body: 'Order {orderNumber} has shipped.',
  },
  ORDER_OUT_FOR_DELIVERY: {
    group: 'ORDER_UPDATES',
    label: 'Order out for delivery',
    when: 'When an order goes out for delivery.',
    title: 'Out for delivery',
    body: 'Order {orderNumber} is out for delivery.',
  },
  ORDER_DELIVERED: {
    group: 'ORDER_UPDATES',
    label: 'Order delivered',
    when: 'When an order is delivered.',
    title: 'Delivered',
    body: 'Order {orderNumber} has been delivered.',
  },
  GOAL_REACHED: {
    group: 'REMINDERS',
    label: 'Goal reached',
    when: "When a member reaches a day's step goal and has its reward to claim.",
    title: 'Goal reached!',
    body: 'Your daily goal reward is ready. Claim it before it expires.',
  },
  CLAIM_EXPIRING: {
    group: 'REMINDERS',
    label: 'Claim about to lapse',
    when: "Before a day's unclaimed reward lapses, by the time set below.",
    title: "Don't miss your reward",
    body: 'Your daily goal reward expires soon. Claim it now.',
  },
  STEPS_REMINDER: {
    group: 'REMINDERS',
    label: 'Steps reminder',
    when: "At the steps reminder time, to a connected member who has not reached today's goal and whose phone has sent no steps recently.",
    title: "Count today's steps",
    body: "Open Habbit so today's steps count towards your goal.",
  },
  STREAK_AT_RISK: {
    group: 'REMINDERS',
    label: 'Streak at risk',
    when: "At the streak reminder time, to a member with a streak of 2 days or more who has not reached today's goal.",
    title: 'Keep your {n}-day streak',
    body: "Reach today's goal to keep it going.",
  },
  MILESTONE_REWARD: {
    group: 'REWARDS_AND_OFFERS',
    label: 'Streak milestone reward',
    when: "When a member's streak reaches a milestone and its reward is ready.",
    title: '{milestone} reached',
    body: 'Your reward is ready: {rewardName}.',
  },
  NEW_REWARD: {
    group: 'REWARDS_AND_OFFERS',
    label: 'A reward for you',
    when: 'When a member is given a new reward.',
    title: 'A reward for you',
    body: '{rewardName} is waiting in Rewards.',
  },
  REWARD_EXPIRING: {
    group: 'REWARDS_AND_OFFERS',
    label: 'Reward about to expire',
    when: "Before a claimed or unclaimed reward's deadline passes, by the time set below.",
    title: 'Your reward expires soon',
    body: 'Open Rewards before {rewardName} is gone.',
  },
}
