-- placeBid.lua
-- Validacion atomica de pujas en Redis.
-- Ejecutado via EVALSHA para maxima eficiencia (el script se carga una vez al arrancar).
-- Redis garantiza que este script se ejecuta como una unidad atomica e indivisible.
--
-- KEYS[1]: auction:{id}:price   -> Precio maximo actual (float como string)
-- KEYS[2]: auction:{id}:bidder  -> UserID del postor lider actual
-- KEYS[3]: auction:{id}:active  -> Existe con valor "1" si la subasta acepta pujas
--
-- ARGV[1]: Monto de la nueva puja
-- ARGV[2]: UserID del postor
-- ARGV[3]: Incremento minimo requerido entre pujas
--
-- Retorna array: { status, detail, previousPrice }
--   status:        "ACCEPTED" | "REJECTED"
--   detail:        nuevo precio (si aceptado) | razon del rechazo
--   previousPrice: precio anterior a esta puja

-- 1. Verificar que la subasta este activa y aceptando pujas
if redis.call('EXISTS', KEYS[3]) == 0 then
  return { 'REJECTED', 'AUCTION_NOT_ACTIVE', '0' }
end

-- 2. Leer estado actual
local currentPrice = tonumber(redis.call('GET', KEYS[1])) or 0
local newAmount    = tonumber(ARGV[1])
local bidderId     = ARGV[2]
local minIncrement = tonumber(ARGV[3]) or 1

-- 3. Validar que el monto sea un numero positivo
if not newAmount or newAmount <= 0 then
  return { 'REJECTED', 'INVALID_AMOUNT', tostring(currentPrice) }
end

-- 4. Validar que la puja supere el minimo requerido (precio actual + incremento)
local minimumRequired = currentPrice + minIncrement
if newAmount < minimumRequired then
  return { 'REJECTED', 'BELOW_MINIMUM', tostring(currentPrice) }
end

-- 5. Impedir que el postor lider actual re-puje (ya esta ganando)
local currentBidder = redis.call('GET', KEYS[2])
if currentBidder and currentBidder ~= '' and currentBidder == bidderId then
  return { 'REJECTED', 'ALREADY_LEADING', tostring(currentPrice) }
end

-- 6. Actualizar atomicamente el precio y el postor lider
redis.call('SET', KEYS[1], tostring(newAmount))
redis.call('SET', KEYS[2], bidderId)

-- Retornar: aceptado, nuevo precio, precio anterior
return { 'ACCEPTED', tostring(newAmount), tostring(currentPrice) }
