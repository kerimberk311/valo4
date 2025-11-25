const { 
    Client, GatewayIntentBits, SlashCommandBuilder, Routes, 
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, 
    TextInputStyle, InteractionType, EmbedBuilder, PermissionFlagsBits
} = require("discord.js");
const { REST } = require("@discordjs/rest");
const fs = require("fs");
require("dotenv").config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

// Kurucu ve mesaj ID dosyası
if(!fs.existsSync("./owner.json")) fs.writeFileSync("./owner.json", JSON.stringify({ owner: null }));
if(!fs.existsSync("./takimMsg.json")) fs.writeFileSync("./takimMsg.json", JSON.stringify({ messageId: null }));

// --- Slash Komutlar ---
const commands = [
    new SlashCommandBuilder()
        .setName("kurucu")
        .setDescription("Bot kurucusunu seçer.")
        .addUserOption(o => o.setName("kullanici").setDescription("Kurucu olacak kişi").setRequired(true)),

    new SlashCommandBuilder()
        .setName("takim")
        .setDescription("Takım kurma panelini açar.")
].map(c => c.toJSON());

// Slash komutları yükle
const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
(async () => {
    try {
        await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
        console.log("✔ Slash komutları yüklendi.");
    } catch (err) { console.error(err); }
})();

// --- Event ---
client.on("interactionCreate", async interaction => {
    try {
        const ownerID = JSON.parse(fs.readFileSync("./owner.json")).owner;

        // --- Slash Komutlar ---
        if(interaction.isChatInputCommand()){
            if(interaction.commandName==="kurucu"){
                if(!interaction.member.permissions.has(PermissionFlagsBits.Administrator))
                    return interaction.reply({content:"❌ Yetkin yok!", ephemeral:true});
                const user = interaction.options.getUser("kullanici");
                fs.writeFileSync("./owner.json", JSON.stringify({ owner: user.id }));
                return interaction.reply(`✅ ${user.username} artık kurucu olarak belirlendi.`);
            }

            if(interaction.commandName==="takim"){
                const button = new ButtonBuilder()
                    .setCustomId("takim_kur")
                    .setLabel("Takım Kur")
                    .setStyle(ButtonStyle.Primary);

                return interaction.reply({
                    content:"Takım oluşturmak için butona bas:",
                    components:[new ActionRowBuilder().addComponents(button)],
                    ephemeral:true
                });
            }
        }

        // --- Button ---
        if(interaction.isButton()){
            if(interaction.customId==="takim_kur" || interaction.customId==="takim_duzenle_modal"){
                if(interaction.customId==="takim_duzenle_modal" && interaction.user.id!==ownerID)
                    return interaction.reply({content:"❌ Sadece kurucu düzenleyebilir.", ephemeral:true});

                const modal = new ModalBuilder().setCustomId("takim_modal").setTitle("Takım Oluştur / Düzenle");
                const rows = [];
                for(let i=1;i<=5;i++){
                    const input = new TextInputBuilder()
                        .setCustomId(`slot${i}`)
                        .setLabel(`${i}. Oyuncu`)
                        .setStyle(TextInputStyle.Short)
                        .setRequired(i===1);
                    rows.push(new ActionRowBuilder().addComponents(input));
                }
                modal.addComponents(...rows);
                return interaction.showModal(modal);
            }

            if(interaction.customId==="takim_gelemeyecek"){
                if(!ownerID) return interaction.reply({content:"❌ Kurucu ayarlanmamış.", ephemeral:true});
                try {
                    const ownerUser = await client.users.fetch(ownerID);
                    await ownerUser.send(`❗ ${interaction.user.username} maça gelemiyor.`);
                    return interaction.reply({content:"Kurucuya bildirildi.", ephemeral:true});
                } catch(err){
                    return interaction.reply({content:"❌ Kurucuya DM gönderilemedi. Belki DM kapalı.", ephemeral:true});
                }
            }

            if(interaction.customId==="takim_duzenle"){
                if(!ownerID) return interaction.reply({content:"❌ Kurucu ayarlanmamış.", ephemeral:true});
                if(interaction.user.id!==ownerID) return interaction.reply({content:"❌ Sadece kurucu düzenleyebilir.", ephemeral:true});

                // Kurucu modal açmak için event tetikle
                interaction.customId = "takim_duzenle_modal";
                await client.emit("interactionCreate", interaction);
            }
        }

        // --- Modal Submit ---
        if(interaction.type===InteractionType.ModalSubmit && interaction.customId==="takim_modal"){
            const oyuncular = [];
            for(let i=1;i<=5;i++) 
                oyuncular.push(interaction.fields.getTextInputValue(`slot${i}`));

            const embed = new EmbedBuilder()
                .setTitle("🎯 Takım Kuruldu / Güncellendi")
                .setColor("Blue")
                .setDescription(oyuncular.map(o=>`• ${o}`).join("\n"))
                .setFooter({text:`Kurucu: ${interaction.user.username}`});

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId("takim_gelemeyecek").setLabel("Gelemeyeceğim").setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId("takim_duzenle").setLabel("Takımı Düzenle").setStyle(ButtonStyle.Secondary)
            );

            const kanalID = "1438963426691907674"; // kendi kanalın ID
            const channel = interaction.guild.channels.cache.get(kanalID);
            if(!channel) return interaction.reply({content:"❌ Kanal bulunamadı.", ephemeral:true});

            // Var olan mesaj ID varsa güncelle
            const msgData = JSON.parse(fs.readFileSync("./takimMsg.json"));
            if(msgData.messageId){
                const oldMsg = await channel.messages.fetch(msgData.messageId).catch(()=>null);
                if(oldMsg){
                    await oldMsg.edit({embeds:[embed], components:[row]});
                    return interaction.reply({content:"Takım güncellendi!", ephemeral:true});
                }
            }

            // Yeni mesaj gönder
            const sentMsg = await channel.send({embeds:[embed], components:[row]});
            fs.writeFileSync("./takimMsg.json", JSON.stringify({ messageId: sentMsg.id }));
            return interaction.reply({content:"Takım başarıyla oluşturuldu!", ephemeral:true});
        }

    } catch(err){
        console.error(err);
        if(interaction.replied || interaction.deferred) interaction.followUp({content:"❌ Hata oluştu", ephemeral:true});
        else interaction.reply({content:"❌ Hata oluştu", ephemeral:true});
    }
});

// --- Botu Başlat ---
client.on("ready",()=>console.log(`Bot giriş yaptı: ${client.user.tag}`));
client.login(process.env.TOKEN);
