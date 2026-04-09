# macrosInfraCheck: virtualization hosts host.get queries

Ниже актуальные запросы для блока `Проверка инфраструктуры: хосты виртуализации`.

Источник:
- `templateids = 25527`
- `status = 0`

## 1. Все хосты виртуализации

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    }
  },
  "id": 1
}
```

## 2. Management + РК

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    },
    "evaltype": 2,
    "tags": [
      { "tag": "Organization_Service", "value": "infra-bckp", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC1-mgmt-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC2-mgmt-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC3-mgmt-Cluster01", "operator": 1 }
    ],
    "selectTags": ["tag", "value"]
  },
  "id": 2
}
```

## 3. Офисы + склады

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    },
    "evaltype": 2,
    "tags": [
      { "tag": "HVCLUSTER", "value": "ClusterKVR-02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterCHASH-01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterDMD-01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterKVR-03", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterMSK-01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterNNOV-02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterSPB-01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterVLAD-02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterKVR-01", "operator": 1 }
    ],
    "selectTags": ["tag", "value"]
  },
  "id": 3
}
```

## 4. DEV-test

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    },
    "evaltype": 2,
    "tags": [
      { "tag": "dctest", "value": "DEV-test", "operator": 1 }
    ],
    "selectTags": ["tag", "value"]
  },
  "id": 4
}
```

## 5. DEV

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    },
    "evaltype": 2,
    "tags": [
      { "tag": "HVCLUSTER", "value": "ClusterOX1-02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "ClusterOX1-03", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC4-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC4-Cluster02", "operator": 1 }
    ],
    "selectTags": ["tag", "value"]
  },
  "id": 5
}
```

## 6. 3DC-Prod

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "templateids": "25527",
    "filter": {
      "status": 0
    },
    "tags": [
      { "tag": "HVCLUSTER", "value": "DC2-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC1-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC3-Cluster01", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC3-Cluster02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "DC2-Cluster02", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "dc1-esxi212.vseinstrumenti.ru", "operator": 1 },
      { "tag": "HVCLUSTER", "value": "dc3-esxi125.vseinstrumenti.ru", "operator": 1 }
    ],
    "selectTags": ["tag", "value"]
  },
  "id": 6
}
```

## Как это используется на странице

Текущая страница делает один общий `host.get` по `templateids=25527`, а потом раскладывает хосты по этим же правилам уже в React.

Из актуализации выше:
- `Офисы + склады` переведены на явный список `HVCLUSTER`
- `DEV` расширен до `ClusterOX1-02`, `ClusterOX1-03`, `DC4-Cluster01`, `DC4-Cluster02`
- `3DC-Prod` использует явные prod-кластеры, без regex по `host`
