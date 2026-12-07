-- Prompt 18: Configurable WhatsApp Message Templates

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS whatsapp_templates jsonb NOT NULL DEFAULT '{
    "receipt_greeting": "Terima kasih, Kak {nama}!",
    "greet": [
      {
        "id": "00000000-0000-4000-8000-000000000001",
        "name": "Sapaan biasa",
        "body": "Halo Kak {nama}, ini {toko}. Sudah lama tidak mampir, ditunggu ya."
      }
    ]
  }'::jsonb;
