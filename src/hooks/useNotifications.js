import { useEffect, useState } from "react";

export const NOTIFICATIONS_STORAGE_KEY =
  "taskflow-team-board.notifications";

function loadNotifications() {
  try {
    const savedNotifications = window.localStorage.getItem(
      NOTIFICATIONS_STORAGE_KEY
    );
    if (savedNotifications === null) return [];

    const parsedNotifications = JSON.parse(savedNotifications);
    if (
      !Array.isArray(parsedNotifications) ||
      parsedNotifications.some(
        (notification) =>
          !notification ||
          typeof notification.id !== "string" ||
          typeof notification.message !== "string" ||
          typeof notification.createdAt !== "string" ||
          !Number.isFinite(Date.parse(notification.createdAt)) ||
          typeof notification.read !== "boolean"
      )
    ) {
      throw new Error("Saved notifications are invalid.");
    }
    return parsedNotifications.slice(0, 20);
  } catch (error) {
    console.error("Unable to restore saved notifications.", error);
    return [];
  }
}

export default function useNotifications() {
  const [notifications, setNotifications] = useState(loadNotifications);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(notifications)
      );
    } catch (error) {
      console.error("Unable to save notifications.", error);
    }
  }, [notifications]);

  function addNotification(message) {
    setNotifications((previousNotifications) =>
      [
        {
          id: crypto.randomUUID(),
          message,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...previousNotifications,
      ].slice(0, 20)
    );
  }

  function markNotificationsRead() {
    setNotifications((previousNotifications) =>
      previousNotifications.map((notification) =>
        notification.read
          ? notification
          : { ...notification, read: true }
      )
    );
  }

  return { notifications, addNotification, markNotificationsRead };
}
