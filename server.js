const express = require('express');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const BACKUP_FILE = path.join(__dirname, 'estructura_chats.json');

// Base de datos de salas, usuarios autorizados e historial
let sistemaChats = {
    // 👥 Lista oficial de usuarios (¡Santiago incluido!)
    usuarios: ["seteban", "joel", "alejandro", "maria_paula", "santiago"], 
    salas: {
        "grupo-general": {
            nombre: "💬 Grupo General",
            miembros: ["seteban", "joel", "alejandro", "maria_paula", "santiago"],
            mensajes: []
        },
        // --- CHATS DE SETEBAN ---
        "chat-seteban-joel": {
            nombre: "🔒 Privado: seteban y joel",
            miembros: ["seteban", "joel"],
            mensajes: []
        },
        "chat-seteban-alejandro": {
            nombre: "🔒 Privado: seteban y alejandro",
            miembros: ["seteban", "alejandro"],
            mensajes: []
        },
        "chat-seteban-maria": {
            nombre: "🔒 Privado: seteban y maria_paula",
            miembros: ["seteban", "maria_paula"],
            mensajes: []
        },
        "chat-seteban-santiago": {
            nombre: "🔒 Privado: seteban y santiago",
            miembros: ["seteban", "santiago"],
            mensajes: []
        },
        // --- CHATS DE JOEL ---
        "chat-joel-alejandro": {
            nombre: "🔒 Privado: joel y alejandro",
            miembros: ["joel", "alejandro"],
            mensajes: []
        },
        "chat-joel-maria": {
            nombre: "🔒 Privado: joel y maria_paula",
            miembros: ["joel", "maria_paula"],
            mensajes: []
        },
        "chat-joel-santiago": {
            nombre: "🔒 Privado: joel y santiago",
            miembros: ["joel", "santiago"],
            mensajes: []
        },
        // --- CHATS DE ALEJANDRO ---
        "chat-alejandro-maria": {
            nombre: "🔒 Privado: alejandro y maria_paula",
            miembros: ["alejandro", "maria_paula"],
            mensajes: []
        },
        "chat-alejandro-santiago": {
            nombre: "🔒 Privado: alejandro y santiago",
            miembros: ["alejandro", "santiago"],
            mensajes: []
        },
        // --- CHATS DE MARIA PAULA ---
        "chat-maria-santiago": {
            nombre: "🔒 Privado: maria_paula y santiago",
            miembros: ["maria_paula", "santiago"],
            mensajes: []
        }
    }
};

// Cargar copia de seguridad si existe
if (fs.existsSync(BACKUP_FILE)) {
    try {
        sistemaChats = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8'));
        console.log("📂 Historial de salas recuperado con éxito.");
    } catch (err) {
        console.error("❌ Error al cargar las salas.");
    }
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Servidor Multi-Salas con Santiago listo en puerto ${PORT}`);
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
    let usuarioIdentificado = "";

    ws.on('message', (data) => {
        try {
            const paquete = JSON.parse(data.toString());

            // 1. INICIO DE SESIÓN
            if (paquete.type === 'login') {
                const usuario = paquete.nombre.toLowerCase().trim();
                
                // Verificar si el usuario existe en el sistema
                if (!sistemaChats.usuarios.includes(usuario)) {
                    ws.send(JSON.stringify({ type: 'error', texto: 'Usuario no registrado' }));
                    return;
                }

                usuarioIdentificado = usuario;
                ws.usuario = usuario;

                // Buscar solo las salas donde este usuario tiene permiso de entrar
                let salasPermitidas = {};
                for (const idSala in sistemaChats.salas) {
                    if (sistemaChats.salas[idSala].miembros.includes(usuarioIdentificado)) {
                        salasPermitidas[idSala] = {
                            nombre: sistemaChats.salas[idSala].nombre,
                            mensajes: sistemaChats.salas[idSala].mensajes
                        };
                    }
                }

                ws.send(JSON.stringify({ type: 'init', salas: salasPermitidas, usuario: usuarioIdentificado }));
                return;
            }

            // 2. ENVIAR MENSAJE A UNA SALA
            if (paquete.type === 'msg') {
                const idSala = paquete.sala;
                const sala = sistemaChats.salas[idSala];

                if (!sala || !sala.miembros.includes(usuarioIdentificado)) {
                    ws.send(JSON.stringify({ type: 'error', texto: 'No tienes acceso a esta sala' }));
                    return;
                }

                const nuevoMsg = {
                    remitente: usuarioIdentificado,
                    texto: paquete.texto,
                    fecha: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                };

                sala.mensajes.push(nuevoMsg);
                if (sala.mensajes.length > 40) sala.mensajes.shift();

                fs.writeFileSync(BACKUP_FILE, JSON.stringify(sistemaChats, null, 2));

                wss.clients.forEach(client => {
                    if (client.readyState === 1 && client.usuario && sala.miembros.includes(client.usuario)) {
                        client.send(JSON.stringify({ type: 'msg', sala: idSala, data: nuevoMsg }));
                    }
                });
            }

        } catch (e) {
            console.log("Error procesando paquete");
        }
    });
});
