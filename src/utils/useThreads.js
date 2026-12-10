import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase/config";

// Live list of the signed-in user's message threads (as lecturer or as student), newest first.
export function useThreads(user) {
  const [threads, setThreads] = useState([]);
  const isLecturer = user?.role === "lecturer";

  useEffect(() => {
    if (!user?.uid || (user.role !== "lecturer" && user.role !== "student")) return undefined;
    const field = isLecturer ? "lecturerUid" : "studentUid";
    return onSnapshot(
      query(collection(db, "threads"), where(field, "==", user.uid)),
      (snap) => setThreads(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.lastMessageAt).localeCompare(String(a.lastMessageAt)))
      ),
      () => setThreads([]),
    );
  }, [user?.uid, user?.role, isLecturer]);

  const unread = useMemo(
    () => threads.filter((t) => (isLecturer ? t.lecturerUnread : t.studentUnread)).length,
    [threads, isLecturer],
  );
  return { threads, unread };
}
