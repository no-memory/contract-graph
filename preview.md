    n_cond_124{cost > 100 && package == "as…}
    n_const_125["CN"]
    n_const_126["US"]
flowchart LR
    src.shipping.cost --> n_cond_124
    n_const_125  |"yes"|--> tgt.shipTo.countryCode
    n_const_126  |"no"|--> tgt.shipTo.countryCode
    n_cond_124  |"yes"|-.-> n_const_125
    n_cond_124  |"no"|-.-> n_const_126


[
  {
    "operation": "shift",
    "spec": {
      "shipping.cost": "shipTo.countryCode"
    }
  }
]