import TelegramBot from 'node-telegram-bot-api';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import http from 'http';

dotenv.config();

// Инициализация Supabase
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_KEY!
);

// Инициализация бота
const token = process.env.TELEGRAM_BOT_TOKEN!;
const bot = new TelegramBot(token, { polling: true });

console.log('🤖 VoltRu Bot (ТЕСТОВЫЙ) запущен!');

// HTTP-сервер для Render
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('VoltRu Bot is running');
}).listen(port, () => {
  console.log(`✅ Server is listening on port ${port}`);
});

// Секретная команда для входа сотрудников
const ADMIN_SECRET = 'VoltRun';

// Хранилище сессий регистрации
const registrationSessions: Record<number, { step: string; data: any }> = {};

// ============================================
// ФУНКЦИЯ ПРОВЕРКИ РЕГИСТРАЦИИ
// ============================================
async function isUserRegistered(telegramId: number): Promise<boolean> {
  const { data, error } = await supabase
    .from('telegram_users')
    .select('is_registered')
    .eq('telegram_id', telegramId)
    .single();

  return !error && data?.is_registered === true;
}

// ============================================
// ФУНКЦИЯ ПОЛУЧЕНИЯ ПРОФИЛЯ
// ============================================
async function getUserProfile(telegramId: number) {
  const { data, error } = await supabase
    .from('telegram_users')
    .select('*')
    .eq('telegram_id', telegramId)
    .single();

  if (error) {
    console.error('Ошибка получения профиля:', error);
    return null;
  }

  return data;
}

// ============================================
// ФУНКЦИЯ СОХРАНЕНИЯ ПОЛЬЗОВАТЕЛЯ
// ============================================
async function saveUser(telegramId: number, data: any) {
  const { error } = await supabase
    .from('telegram_users')
    .upsert({
      telegram_id: telegramId,
      full_name: data.full_name,
      phone: data.phone,
      is_registered: true,
      registered_at: new Date().toISOString()
    }, {
      onConflict: 'telegram_id'
    });

  if (error) {
    console.error('Ошибка сохранения пользователя:', error);
    throw error;
  }
}

// ============================================
// ФУНКЦИЯ ОТПРАВКИ В ПРИЛОЖЕНИЕ
// ============================================
async function sendToApp(chatId: number, telegramId: number, userName: string) {
  // Создаем токен авторизации
  const authToken = Buffer.from(JSON.stringify({
    userId: telegramId,
    telegramId: telegramId,
    timestamp: Date.now()
  })).toString('base64');

  const appUrl = `https://voltru.vercel.app/?auth=${authToken}`;

  await bot.sendMessage(chatId,
    `✅ Добро пожаловать, ${userName}!\n\n` +
    '🎉 Регистрация завершена!\n\n' +
    'Теперь вы можете бронировать инструменты через наше приложение.',
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🚀 Открыть приложение', web_app: { url: appUrl } }]
        ]
      }
    }
  );
}

// ============================================
// ГЛАВНЫЙ ОБРАБОТЧИК СООБЩЕНИЙ
// ============================================
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from?.id;
  const text = msg.text;

  if (!userId || !text) return;

  console.log(`\n📨 Сообщение от ${userId}: "${text}"`);

  // ============================================
  // СЕКРЕТНАЯ КОМАНДА /admin VoltRun
  // ============================================
  if (text === `/admin ${ADMIN_SECRET}`) {
    const loginUrl = `https://voltru.vercel.app/login`;
    
    await bot.sendMessage(chatId,
      '🔐 Вход для сотрудников\n\n' +
      'Нажмите кнопку ниже чтобы перейти на страницу входа.\n\n' +
      '⚠️ Используйте ваши учетные данные:\n' +
      '• Владелец: admin / admin123\n' +
      '• Менеджер: manager / manager123',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '🔑 Войти как сотрудник', web_app: { url: loginUrl } }]
          ]
        }
      }
    );
    return;
  }

  // ============================================
  // КОМАНДА /start
  // ============================================
  if (text === '/start') {
    // Проверяем зарегистрирован ли пользователь
    const isRegistered = await isUserRegistered(userId);

    if (isRegistered) {
      // Пользователь уже зарегистрирован - показываем меню
      const profile = await getUserProfile(userId);
      const userName = profile?.full_name || 'Пользователь';

      await bot.sendMessage(chatId,
        `✅ Добро пожаловать, ${userName}!\n\n` +
        '🏠 Главное меню\n\nВыберите действие:',
        {
          reply_markup: {
            keyboard: [
              [{ text: '📋 Мои брони' }, { text: '👤 Профиль' }],
              [{ text: '🌐 Открыть приложение' }, { text: '❓ Помощь' }]
            ],
            resize_keyboard: true
          }
        }
      );
    } else {
      // Новый пользователь - начинаем упрощенную регистрацию
      registrationSessions[userId] = { step: 'ask_name', data: {} };

      await bot.sendMessage(chatId,
        '👋 Добро пожаловать в VoltRu!\n\n' +
        '📝 Для бронирования инструмента нужна регистрация.\n\n' +
        'Укажите ваше ФИО (например: Иванов Иван Иванович):'
      );
      console.log('✅ Отправлен запрос ФИО');
    }
    return;
  }

  // ============================================
  // КНОПКИ МЕНЮ
  // ============================================
  if (text === '🏠 Главное меню') {
    const isRegistered = await isUserRegistered(userId);
    
    if (isRegistered) {
      const profile = await getUserProfile(userId);
      const userName = profile?.full_name || 'Пользователь';

      await bot.sendMessage(chatId,
        `✅ Добро пожаловать, ${userName}!\n\n` +
        '🏠 Главное меню\n\nВыберите действие:',
        {
          reply_markup: {
            keyboard: [
              [{ text: '📋 Мои брони' }, { text: '👤 Профиль' }],
              [{ text: '🌐 Открыть приложение' }, { text: '❓ Помощь' }]
            ],
            resize_keyboard: true
          }
        }
      );
    } else {
      await bot.sendMessage(chatId, '❌ Вы не зарегистрированы. Напишите /start');
    }
    return;
  }

  if (text === '📋 Мои брони') {
    const isRegistered = await isUserRegistered(userId);
    
    if (!isRegistered) {
      await bot.sendMessage(chatId, '❌ Вы не зарегистрированы. Напишите /start');
      return;
    }

    // Отправляем ссылку на страницу "Мои аренды"
    const appUrl = `https://voltru.vercel.app/my-rentals?telegram_id=${userId}`;

    await bot.sendMessage(chatId,
      '📋 Ваши аренды:\n\n' +
      'Нажмите кнопку ниже чтобы посмотреть список ваших аренд.',
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: '📋 Открыть мои аренды', web_app: { url: appUrl } }]
          ]
        }
      }
    );
    return;
  }

  if (text === '👤 Профиль') {
    const isRegistered = await isUserRegistered(userId);
    
    if (!isRegistered) {
      await bot.sendMessage(chatId, '❌ Вы не зарегистрированы. Напишите /start');
      return;
    }

    const profile = await getUserProfile(userId);

    if (profile) {
      let message = '👤 Ваш профиль:\n\n';
      message += `ФИО: ${profile.full_name}\n`;
      message += `Телефон: ${profile.phone}\n`;

      await bot.sendMessage(chatId, message);
    } else {
      await bot.sendMessage(chatId, '❌ Профиль не найден. Напишите /start для регистрации.');
    }
    return;
  }

  if (text === '🌐 Открыть приложение') {
    const isRegistered = await isUserRegistered(userId);
    
    if (!isRegistered) {
      await bot.sendMessage(chatId, '❌ Вы не зарегистрированы. Напишите /start');
      return;
    }

    const profile = await getUserProfile(userId);
    const userName = profile?.full_name || 'Пользователь';

    await sendToApp(chatId, userId, userName);
    return;
  }

  if (text === '❓ Помощь') {
    await bot.sendMessage(chatId,
      '❓ Помощь\n\n' +
      '/start - начать работу с ботом\n' +
      '📋 Мои брони - просмотр броней\n' +
      '👤 Профиль - ваши данные\n' +
      '🌐 Открыть приложение - вход в Mini App\n\n' +
      '📞 Менеджер: Амалия\n' +
      '📱 +7 (902) 196-56-27'
    );
    return;
  }

  // ============================================
  // ОБРАБОТКА РЕГИСТРАЦИИ
  // ============================================
  const session = registrationSessions[userId];

  if (!session) {
    await bot.sendMessage(chatId, 'Напишите /start для начала работы');
    return;
  }

  console.log(`📝 Текущий шаг: ${session.step}`);

  // ШАГ 1: Запрос ФИО
  if (session.step === 'ask_name') {
    if (text.length < 5) {
      await bot.sendMessage(chatId, '❌ ФИО слишком короткое. Укажите полное ФИО:');
      return;
    }

    session.data.full_name = text;
    session.step = 'ask_phone';

    await bot.sendMessage(chatId, '📞 Укажите ваш номер телефона (например: +7 902 196 56 27):');
    console.log('✅ ФИО сохранено, запрошен телефон');
    return;
  }

  // ШАГ 2: Запрос телефона
  if (session.step === 'ask_phone') {
    // Простая валидация телефона
    const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
    const cleanedPhone = text.replace(/\D/g, '');

    if (cleanedPhone.length < 10) {
      await bot.sendMessage(chatId,
        '❌ Неверный формат телефона!\n\n' +
        'Примеры правильного формата:\n' +
        '• +7 902 196 56 27\n' +
        '• 89021965627\n' +
        '• +79021965627\n\n' +
        'Попробуйте ещё раз:'
      );
      return;
    }

    // Форматируем телефон
    let formattedPhone = cleanedPhone;
    if (formattedPhone.startsWith('8')) {
      formattedPhone = '+7' + formattedPhone.slice(1);
    } else if (!formattedPhone.startsWith('+')) {
      formattedPhone = '+' + formattedPhone;
    }

    session.data.phone = formattedPhone;

    // Сохраняем пользователя в базу
    try {
      await saveUser(userId, session.data);
      delete registrationSessions[userId];

      console.log('✅ Регистрация завершена и сохранена в БД!');

      // Отправляем в приложение
      await sendToApp(chatId, userId, session.data.full_name);

    } catch (error) {
      console.error('Ошибка при сохранении пользователя:', error);
      await bot.sendMessage(chatId, '❌ Произошла ошибка при регистрации. Попробуйте позже.');
    }
    return;
  }
});

// Обработка ошибок
bot.on('polling_error', (error: any) => {
  console.error('❌ Polling error:', error.code || error.message || error);
});

console.log('✅ Бот готов к работе! Напишите /start в Telegram');
