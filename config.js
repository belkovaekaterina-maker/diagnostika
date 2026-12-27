/* Настройки продукта. Цена не утверждена Екатериной: оплата выключена.
   price_rub: null — это «цена не задана», а не нулевая стоимость. */
window.TRUMA_CONFIG = {
  price_rub: null,
  checkout_enabled: false,
  // Адрес для заявок на личный разбор, если продукт открыт без сервера Truma.
  // Без сервера заявка уходит письмом, которое отправляет сам собственник.
  lead_email: "ai@truma.pro",
  // Обработчик заявок на хостинге (lead.php на Reg.ru). Пусто — заявка письмом или в Telegram.
  lead_endpoint: "",
  // false — статическая публикация без сервера Truma (не спрашивать api/health).
  server_api: false,
  telegram: "https://t.me/ekaterinakvl",
  booking_title: "Записаться на личный разбор"
};
