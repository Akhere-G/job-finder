"use client";

import { useCallback, useEffect, useState } from "react";
import type { NotificationsState } from "./NotificationsMenuSection";
import {
  loadNotifications,
  markNotificationRead,
  type MenuNotification,
} from "./notification-requests";

function withReadAt(
  state: NotificationsState,
  id: string,
  readAt: string | null,
): NotificationsState {
  if (state.status !== "ready") return state;
  return {
    status: "ready",
    notifications: state.notifications.map((item) =>
      item.id === id ? { ...item, readAt } : item,
    ),
  };
}

function toState(notifications: MenuNotification[] | null): NotificationsState {
  return notifications
    ? { status: "ready", notifications }
    : { status: "failed" };
}

function countUnread(state: NotificationsState): number {
  if (state.status !== "ready") return 0;
  let count = 0;
  for (const item of state.notifications) {
    if (item.readAt === null) count += 1;
  }
  return count;
}

export function useMenuNotifications() {
  const [state, setState] = useState<NotificationsState>({
    status: "loading",
  });

  const load = useCallback(async () => {
    setState({ status: "loading" });
    setState(toState(await loadNotifications()));
  }, []);

  useEffect(() => {
    let isCurrent = true;
    loadNotifications().then((notifications) => {
      if (isCurrent) setState(toState(notifications));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  async function open(notification: MenuNotification) {
    if (notification.readAt !== null) return;
    setState((current) =>
      withReadAt(current, notification.id, new Date().toISOString()),
    );
    const marked = await markNotificationRead(notification.id);
    if (!marked) {
      setState((current) => withReadAt(current, notification.id, null));
    }
  }

  return { state, unreadCount: countUnread(state), retry: load, open };
}
