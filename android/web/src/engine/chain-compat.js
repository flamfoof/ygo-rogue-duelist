// The bundled core predates the Link (31) and Pendulum-scale (32) chain queries, which newer utility scripts make
// whenever an effect is registered. While no card can have either, chain.lua answers 0 for them instead.
const TYPE_PENDULUM = 0x1000000;
const TYPE_LINK = 0x4000000;
const QUERIES = [
  [
    TYPE_PENDULUM,
    "Chain.GetTriggeringScale            = chaininfo_fn(CHAININFO_TRIGGERING_LSCALE)",
    "Chain.GetTriggeringScale            = function() return 0 end",
  ],
  [
    TYPE_LINK,
    "Chain.GetTriggeringLink             = chaininfo_fn(CHAININFO_TRIGGERING_LINK)",
    "Chain.GetTriggeringLink             = function() return 0 end",
  ],
];

// chain.lua for a game whose cards have these type bits.
export function chainScript(source, cardTypes) {
  const present = cardTypes.reduce((bits, type) => bits | (type ?? 0), 0);
  return QUERIES.reduce(
    (script, [type, query, answer]) =>
      present & type ? script : script.replace(query, answer),
    source,
  );
}
