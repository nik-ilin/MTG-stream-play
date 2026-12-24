import { catalog } from "./src/scenes.ts";
const ids = catalog.map((s) => s.id).join("|");
import { writeFileSync } from "node:fs";
const str = (n, min = 0) => ({
  ".validate":
    "newData.isString() && newData.val().length <= " +
    n +
    " && newData.val().length >= " +
    min,
});
const int = (min, max) => ({
  ".validate":
    "newData.isNumber() && newData.val()%1==0 && newData.val()>=" +
    min +
    " && newData.val()<=" +
    max,
});
const shape = (write, fields, extra = "true") => ({
  ".write": write,
  ".validate":
    "newData.hasChildren(" +
    JSON.stringify(Object.keys(fields)) +
    ") && (" +
    extra +
    ")",
  ...fields,
  $other: { ".validate": false },
});
const old = "root.child('rooms').child($room)",
  parent = "newData.parent().parent()",
  fresh = "auth!=null && !data.exists() && newData.exists()",
  host = old + ".child('metadata/host').val()==auth.uid",
  member = old + ".child('seats').child(auth.uid).exists()",
  seat = old + ".child('seats').child(auth.uid).val()";
const room = {
  ".read": "auth!=null && $room.matches(/^[a-f0-9-]{36}$/)",
  metadata: shape(
    fresh +
      " && $room.matches(/^[a-f0-9-]{36}$/) && newData.child('host').val()==auth.uid",
    {
      host: str(128, 1),
      name: str(60, 1),
      life: int(1, 999),
      size: int(2, 4),
      format: str(24, 1),
      custom: str(80),
      created: int(1, 9999999999999),
    },
    "newData.parent().child('players/0/uid').val()==auth.uid",
  ),
  seats: {
    $uid: {
      ".write": fresh + " && auth.uid==$uid",
      ".validate":
        "newData.isString() && newData.val().matches(/^[0-5]$/) && " +
        parent +
        ".child('players').child(newData.val()).child('uid').val()==auth.uid",
    },
  },
  players: {
    $slot: shape(
      "auth!=null && newData.exists() && (!data.exists() || data.child('uid').val()==auth.uid)" +
        " && !" +
        old +
        ".child('started').exists() && newData.child('uid').val()==auth.uid",
      {
        uid: str(128, 1),
        name: str(40, 1),
        avatar: str(8),
        deck: str(80),
        commander: str(100),
      },
      "$slot.matches(/^[0-5]$/) && " +
        parent +
        ".child('seats').child(auth.uid).val()==$slot && (" +
        [0, 1, 2, 3, 4, 5]
          .map(
            (i) =>
              "($slot=='" +
              i +
              "' && " +
              parent +
              ".child('metadata/size').val()>" +
              i +
              ")",
          )
          .join(" || ") +
        ")",
    ),
  },
  lobby: {
    $slot: {
      ".write":
        "auth!=null && newData.exists() && !" +
        old +
        ".child('started').exists() && " +
        parent +
        ".child('seats').child(auth.uid).val()==$slot",
      ".validate": "newData.child('ready').isBoolean()",
      ready: { ".validate": "newData.isBoolean()" },
      votes: {
        ".validate": "newData.hasChildren()",
        $scene: {
          ".validate":
            "$scene.matches(/^(" + ids + ")$/) && " + int(1, 100)[".validate"],
        },
      },
      $other: { ".validate": false },
    },
  },
  presence: {
    $uid: {
      $conn: {
        ".write": "auth!=null && $uid==auth.uid && " + member,
        ".validate": "newData.val()==true",
      },
    },
  },
  actions: {
    $id: shape(
      fresh +
        " && " +
        member +
        " && !" +
        old +
        ".child('finished').exists() && newData.child('by').val()==auth.uid && (" +
        host +
        " || (newData.child('kind').val().matches(/^(group|counter|combat|resolveRad|marker|roll)$/) && (" +
        [0, 1, 2, 3, 4, 5]
          .map(
            (i) =>
              "(newData.child('seat').val()==" +
              i +
              " && " +
              seat +
              "=='" +
              i +
              "')",
          )
          .join(" || ") +
        ")" +
        "))",
      {
        by: str(128, 1),
        kind: {
          ".validate":
            "newData.isString() && newData.val().matches(/^(group|counter|combat|resolveRad|marker|roll|scene|turn|reset|start|finish)$/)",
        },
        key: str(140),
        seat: int(0, 5),
        value: int(-9999, 9999),
        undo: str(40),
        time: { ".validate": "newData.val()==now" },
      },
      "newData.child('seat').val()<" +
        old +
        ".child('metadata/size').val() && ((newData.child('kind').val()=='start' && !" +
        old +
        ".child('started').exists() && " +
        parent +
        ".child('started').val()==$id) || (" +
        old +
        ".child('started').exists() && newData.child('kind').val()!='start')) && (newData.child('kind').val()!='finish' || " +
        parent +
        ".child('finished').val()==$id)",
    ),
  },
};
for (const [flag, kind] of [
  ["started", "start"],
  ["finished", "finish"],
])
  room[flag] = {
    ".write": fresh + " && " + host,
    ".validate":
      "newData.isString() && newData.parent().child('actions').child(newData.val()).child('kind').val()=='" +
      kind +
      "'",
  };
room.started[".validate"] +=
  " && (" +
  [2, 3, 4, 5, 6]
    .map(
      (n) =>
        "(" +
        old +
        ".child('metadata/size').val()==" +
        n +
        " && " +
        Array.from(
          { length: n },
          (_, i) => old + ".child('players/" + i + "').exists()",
        ).join(" && ") +
        ")",
    )
    .join(" || ") +
  ")";
room.actions.$id[".validate"] +=
  " && $id.matches(/^[a-zA-Z0-9_-]{1,40}$/) && (newData.child('kind').val()!='roll' || (newData.child('value').val()>0 && (" +
  [2, 4, 6, 8, 10, 12, 20]
    .map(
      (n) =>
        "(newData.child('key').val()=='" +
        (n === 2 ? "Moneda" : "D" + n) +
        "' && newData.child('value').val()<=" +
        n +
        ")",
    )
    .join(" || ") +
  ")))";
const kind = "newData.child('kind').val()",
  key = "newData.child('key').val()",
  value = "newData.child('value').val()",
  undo = "newData.child('undo').val()";
room.actions.$id[".validate"] += `
 && (${kind}!='scene' || ${key}.matches(/^(${ids})$/))
 && (${kind}!='resolveRad' || (${key}=='Radiación' && ((${undo}=='' && ${value}<=0) || (${undo}!='' && ${value}>=0))))
 && (${kind}!='combat' || (${key}.beginsWith('Daño #') && ((${undo}=='' && ${value}>0) || (${undo}!='' && ${value}<0))))
 && (${kind}!='marker' || ((${key}=='Monarca'||${key}=='Iniciativa') && (${value}==0||${value}==1||(${undo}!=''&&${value}==-1))))
 && (${kind}!='counter' || (${key}!='Monarca' && ${key}!='Iniciativa' && ${key}!=''))
`;
const action = room.actions.$id;
const origin =
  old +
  ".child('actions').child(newData.parent().parent().child('undo').val()).child('changes').child($i)";
action.battlefield = {
  ".validate":
    "newData.hasChildren(['id','mode','version']) && newData.parent().child('kind').val()=='start'",
  id: {
    ".validate":
      "newData.isString() && newData.val().matches(/^(" + ids + ")$/)",
  },
  mode: {
    ".validate":
      "newData.isString() && newData.val().matches(/^(Adaptive|Manual|Random)$/)",
  },
  version: int(1, 1),
  $other: { ".validate": false },
};
const change = shape(
  false,
  {
    counter: str(140, 1),
    before: int(-999999, 999999),
    after: int(-999999, 999999),
    delta: int(-9999, 9999),
  },
  `
 $i.matches(/^(0|[1-9][0-9]?)$/)
 && (newData.parent().parent().child('undo').val()=='' && newData.child('delta').val()!=0 || (newData.parent().parent().child('undo').val()!='' && ${origin}.child('counter').val()==newData.child('counter').val() && (newData.child('counter').val().matches(/^(Monarca|Iniciativa)$/) || ${origin}.child('delta').val()+newData.child('delta').val()==0)))
 && newData.child('after').val()==newData.child('before').val()+newData.child('delta').val()
 && (newData.child('counter').val()=='Vida'||newData.child('after').val()>=0)
 && (!newData.child('counter').val().matches(/^(Monarca|Iniciativa)$/)||newData.child('after').val()<=1)
`,
);
delete change[".write"];
Object.assign(action, {
  changes: { $i: change },
  seq: int(1, 999999),
  previous: str(40),
  actionId: str(36, 36),
  matchId: str(36, 36),
  playerId: str(128, 1),
});
const prev = old + ".child('actions').child(newData.child('previous').val())";
const target = old + ".child('actions').child(" + undo + ")";
const fields = [
  "changes",
  "seq",
  "previous",
  "actionId",
  "matchId",
  "playerId",
];
action[".validate"] +=
  ` && ((${kind}!='group' && $id!='firstEdit' && !$id.matches(/^[a-f0-9-]{36}$/) && ${fields.map((f) => "!newData.child('" + f + "').exists()").join(" && ")}) ||
(${kind}=='group' && newData.hasChildren(${JSON.stringify(fields)}) && newData.child('changes/0').exists()
 && newData.child('matchId').val()==$room && newData.child('actionId').val().matches(/^[a-f0-9-]{36}$/)
 && newData.child('actionId').val()!=$id && !${old}.child('actions').child(newData.child('actionId').val()).exists()
 && (${[0, 1, 2, 3, 4, 5].map((i) => "(newData.child('seat').val()==" + i + " && newData.child('playerId').val()==" + old + ".child('players/" + i + "/uid').val())").join(" || ")})
 && ((${undo}=='') || (${target}.child('by').val()==auth.uid && ${target}.child('seat').val()==newData.child('seat').val() && ${target}.child('kind').val()=='group' && ${target}.child('undo').val()==''))
 && (($id=='firstEdit' && newData.child('seq').val()==1 && newData.child('previous').val()=='') ||
 (newData.child('previous').val().matches(/^[a-zA-Z0-9_-]{1,40}$/) && ${prev}.child('actionId').val()==$id && newData.child('seq').val()==${prev}.child('seq').val()+1))))`;
const roomAvatars = {
  $room: {
    ".read": "auth!=null && " + member,
    $uid: {
      ".write": "auth!=null && auth.uid==$uid && " + member,
      ".validate":
        "newData.isString() && newData.val().length<=80023 && (newData.val().matches(/^[a-z]{1,8}$/) || newData.val().matches(/^data:image[\\/]((webp)|(jpeg));base64,[A-Za-z0-9+\\/]+=*$/))",
    },
  },
};
writeFileSync(
  "database.rules.json",
  JSON.stringify({ rules: { roomAvatars, rooms: { $room: room } } }, null, 2),
);
