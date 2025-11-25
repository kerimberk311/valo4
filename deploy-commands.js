const { 
    Client, GatewayIntentBits, Partials, SlashCommandBuilder, Routes, 
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, 
    TextInputStyle, InteractionType, EmbedBuilder, PermissionFlagsBits 
} = require("discord.js");
const { REST } = require("@discordjs/rest");
const fs = require("fs");
require("dotenv").config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// Dosyalar otomatik oluşturulur
if(!fs.existsSync("./owner.json")) fs.writeFileSync("./owner.json", JSON.stringify({ owner: null }));
if(!fs.existsSync("./matches.json")) fs.writeFileSync("./matches.json", "[]");
if(!fs.existsSync("./stats.json")) fs.writeFileSync("./stats.json", "{}");

// --- Slash Komutlar ---
const commands = [
    new SlashCommandBuilder()
        .setName("kurucu")
        .setDescription("Bot kurucusunu seçer.")
        .addUserOption(o => o.setName("kullanici").setDescription("Kurucu olacak kişi").setRequired(true)),

    new SlashCommandBuilder()
        .setName("takim")
        .setDescription("Takım kurma panelini açar."),

    new SlashCommandBuilder()
        .setName("addmatch")
        .setDescription("Yeni maç ekler.")
        .addStringOption(o => o.setName("takim1").setDescription("Takım 1").setRequired(true))
        .addStringOption(o => o.setName("takim2").setDescription("Takım 2").setRequired(true))
        .addStringOption(o => o.setName("tarih").setDescription("Tarih").setRequired(true))
        .addStringOption(o => o.setName("saat").setDescription("Saat").setRequired(true)),

    new SlashCommandBuilder()
        .setName("listmatches")
        .setDescription("Kayıtlı maçları listeler."),

    new SlashCommandBuilder()
        .setName("stats")
        .setDescription("Oyuncuya kill ve death ekler.")
        .addUserOption(o => o.setName("oyuncu").setDescription("Oyuncu").setRequired(true))
        .addIntegerOption(o => o.setName("kill").setDescription("Kill").setRequired(true))
        .addIntegerOption(o => o.setName("death").setDescription("Death").setRequired(true)),

    new SlashCommandBuilder()
        .setName("leaderboard")
        .setDescription("Kill sıralamasını gösterir."),

    new SlashCommandBuilder()
        .setName("giverole")
        .setDescription("Kullanıcıya rol verir.")
        .addUserOption(o => o.setName("kullanici").setDescription("Kişi").setRequired(true))
        .addRoleOption(o => o.setName("rol").setDescription("Rol").setRequired(true)),

    new SlashCommandBuilder()
        .setName("takerole")
        .setDescription("Kullanıcıdan rol alır.")
        .addUserOption(o => o.setName("kullanici").setDescription("Kişi").setRequired(true))
        .addRoleOption(o => o.setName("rol").setDescription("Rol").setRequired(true))
].map(c => c.toJSON());

// Slash komutları yükle
const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
(async () => {
    try {
        await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
        console.log("✔ Slash komutları yüklendi.");
    } catch (err) { console.error(err); }
})();

// --- Event: Interaction ---
client.on("interactionCreate", async interaction => {
    try {
        // --- Slash komutlar ---
        if(interaction.isChatInputCommand()){
            // Kurucu seçme
            if(interaction.commandName==="kurucu"){
                if(!interaction.member.permissions.has(PermissionFlagsBits.Administrator))
                    return interaction.reply({content:"❌ Yetkin yok!", ephemeral:true});
                const user = interaction.options.getUser("kullanici");
                fs.writeFileSync("./owner.json", JSON.stringify({ owner: user.id }));
                return interaction.reply(`✅ ${user.username} artık kurucu olarak belirlendi.`);
            }

            // Takım kurma
            if(interaction.commandName==="takim"){
                const button = new ButtonBuilder()
                    .setCustomId("takim_kur")
                    .setLabel("Takım Kur")
                    .setStyle(ButtonStyle.Primary);
                return interaction.reply({ content:"Takım oluşturmak için butona bas:", components:[new ActionRowBuilder().addComponents(button)], ephemeral:true });
            }

            // Maç ekleme
            if(interaction.commandName==="addmatch"){
                const m = {
                    t1: interaction.options.getString("takim1"),
                    t2: interaction.options.getString("takim2"),
                    tarih: interaction.options.getString("tarih"),
                    saat: interaction.options.getString("saat")
                };
                const data = JSON.parse(fs.readFileSync("matches.json"));
                data.push(m);
                fs.writeFileSync("matches.json", JSON.stringify(data,null,2));
                return interaction.reply(`✔ Maç eklendi: **${m.t1} vs ${m.t2}** — ${m.tarih} ${m.saat}`);
            }

            // Maç listeleme
            if(interaction.commandName==="listmatches"){
                const data = JSON.parse(fs.readFileSync("matches.json"));
                if(!data.length) return interaction.reply("❌ Kayıtlı maç yok.");
                let msg = "📅 **Maç Listesi:**\n\n";
                data.forEach((m,i)=>msg+=`**${i+1}.** ${m.t1} vs ${m.t2} — ${m.tarih} ${m.saat}\n`);
                return interaction.reply(msg);
            }

            // Stats
            if(interaction.commandName==="stats"){
                const user = interaction.options.getUser("oyuncu");
                const kill = interaction.options.getInteger("kill");
                const death = interaction.options.getInteger("death");
                let stats = JSON.parse(fs.readFileSync("stats.json"));
                if(!stats[user.id]) stats[user.id]={kill:0,death:0};
                stats[user.id].kill+=kill; stats[user.id].death+=death;
                fs.writeFileSync("stats.json",JSON.stringify(stats,null,2));
                return interaction.reply(`📊 ${user.username} güncellendi.\nKill:${stats[user.id].kill} | Death:${stats[user.id].death}`);
            }

            // Leaderboard
            if(interaction.commandName==="leaderboard"){
                const stats = JSON.parse(fs.readFileSync("stats.json"));
                const sorted = Object.entries(stats).sort((a,b)=>b[1].kill-a[1].kill);
                let msg="🏆 **Leaderboard:**\n\n";
                sorted.forEach(([id,st],i)=>msg+=`**${i+1}.** <@${id}> — Kill:${st.kill} | Death:${st.death}\n`);
                return interaction.reply(msg);
            }

            // Rol verme
            if(interaction.commandName==="giverole"){
                const member = interaction.options.getMember("kullanici");
                const role = interaction.options.getRole("rol");
                await member.roles.add(role);
                return interaction.reply(`✔ ${member.user.username} → ${role.name} rolü verildi.`);
            }

            // Rol alma
            if(interaction.commandName==="takerole"){
                const member = interaction.options.getMember("kullanici");
                const role = interaction.options.getRole("rol");
                await member.roles.remove(role);
                return interaction.reply(`🗑 ${member.user.username} → ${role.name} rolü alındı.`);
            }
        }

        // --- Button ve Modal ---
        if(interaction.isButton()){
            const ownerData = JSON.parse(fs.readFileSync("./owner.json"));
            const ownerID = ownerData.owner;

            if(interaction.customId==="takim_kur"){
                const modal = new ModalBuilder().setCustomId("takim_modal").setTitle("Takım Oluştur");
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
                try{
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
                return interaction.reply({content:"Takım düzenleme işlemi başlatıldı.", ephemeral:true});
            }
        }

        if(interaction.type===InteractionType.ModalSubmit){
            if(interaction.customId==="takim_modal"){
                const oyuncular = [];
                for(let i=1;i<=5;i++) oyuncular.push(interaction.fields.getTextInputValue(`slot${i}`));

                const embed = new EmbedBuilder()
                    .setTitle("🎯 Yeni Takım Kuruldu")
                    .setColor("Blue")
                    .setDescription(oyuncular.map(o=>`• ${o}`).join("\n"))
                    .setFooter({text:`Kurucu: ${interaction.user.username}`});

                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("takim_gelemeyecek").setLabel("Gelemeyeceğim").setStyle(ButtonStyle.Danger),
                    new ButtonBuilder().setCustomId("takim_duzenle").setLabel("Takımı Düzenle").setStyle(ButtonStyle.Secondary)
                );

                const kanalID = "1438963426691907674"; // kendi kanal
                const channel = interaction.guild.channels.cache.get(kanalID);
                await channel.send({embeds:[embed], components:[row]});
                return interaction.reply({content:"Takım başarıyla oluşturuldu!", ephemeral:true});
            }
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
