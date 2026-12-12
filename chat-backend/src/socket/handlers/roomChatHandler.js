const createRoomChat = (io, socket) => {
    socket.on("join-room", (roomName) => {
        if (typeof roomName !== "string" || !roomName.trim()) return;
        socket.join(roomName.trim());
    });
    
    socket.on("new-msg", (payload) => {
        const { message, roomName } = payload || {};
        if (typeof roomName !== "string" || !roomName.trim()) return;
        if (typeof message !== "string" || !message.trim()) return;
        
        io.to(roomName.trim()).emit("new-msg", {
            username: socket.user.username,
            message: message.trim(),
        });
    });
};

module.exports = createRoomChat;
