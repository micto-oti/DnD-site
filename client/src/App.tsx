import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";

import { getToken } from "@/api/client.js";
import { getRooms } from "@/api/rooms.js";
import LoginPage from "@/pages/LoginPage";
import LobbyPage from "@/pages/LobbyPage";
import RoomPage from "@/pages/RoomPage";

function RoomRoute({ editor = false }: { editor?: boolean }) {
    const { id } = useParams();
    const token = getToken();
    const [permitted, setPermitted] = useState<string>();

    useEffect(() => {
        if (!token || !editor || !id) return;
        const controller = new AbortController();
        // Check the authenticated membership before opening a room socket.
        void getRooms(controller.signal).then(rooms => {
            if (!controller.signal.aborted) setPermitted(rooms.some(r => r.id === id && r.role === "gm") ? id : "");
        }).catch(() => {
            if (!controller.signal.aborted) setPermitted("");
        });
        return () => controller.abort();
    }, [editor, id, token]);

    if (!token) return <Navigate to="/login" replace />;
    if (editor && permitted === "") return <Navigate to="/lobby" replace />;
    if (editor && permitted !== id) return null;
    return <RoomPage key={(editor ? "editor:" : "room:") + id} editor={editor} />;
}

function App(): React.JSX.Element
{
    return (
        <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/lobby" element={<LobbyPage />} />
            <Route path="/editor/:id" element={<RoomRoute editor />} />
            <Route path="/room/:id" element={<RoomRoute />} />
            <Route path="/" element={<Navigate to="/lobby" replace />} />
            <Route path="*" element={<Navigate to="/lobby" replace />} />
        </Routes>
    );
}

export default App;