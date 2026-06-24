from fastapi import APIRouter, Request, HTTPException
from bson import ObjectId
from typing import Dict, Any

router = APIRouter()

@router.get("/seller/{seller_id}", response_model=Dict[str, Any])
async def get_seller_stats(seller_id: str, request: Request):
    db = request.app.state.db
    if not db:
        raise HTTPException(status_code=500, detail="Database connection failed")

    try:
        seller_obj_id = ObjectId(seller_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid seller ID format")

    # 1. Pipeline de agregacion para Subastas del Vendedor
    pipeline = [
        {"$match": {"sellerId": seller_obj_id}},
        {
            "$group": {
                "_id": None,
                "total_auctions": {"$sum": 1},
                "total_views": {"$sum": "$viewCount"},
                "total_bids": {"$sum": "$totalBids"},
                "sold_auctions": {
                    "$sum": {"$cond": [{"$eq": ["$status", "sold"]}, 1, 0]}
                },
                "active_auctions": {
                    "$sum": {"$cond": [{"$eq": ["$status", "active"]}, 1, 0]}
                }
            }
        }
    ]

    cursor = db.auctions.aggregate(pipeline)
    result_list = await cursor.to_list(length=1)

    if not result_list:
        return {
            "totalAuctions": 0,
            "totalViews": 0,
            "totalBids": 0,
            "soldAuctions": 0,
            "activeAuctions": 0,
            "conversionRate": 0.0,
            "averageBidsPerAuction": 0.0
        }

    stats = result_list[0]
    total_auctions = stats.get("total_auctions", 0)
    sold_auctions = stats.get("sold_auctions", 0)
    total_bids = stats.get("total_bids", 0)

    conversion_rate = (sold_auctions / total_auctions * 100) if total_auctions > 0 else 0.0
    avg_bids = (total_bids / total_auctions) if total_auctions > 0 else 0.0

    return {
        "totalAuctions": total_auctions,
        "totalViews": stats.get("total_views", 0),
        "totalBids": total_bids,
        "soldAuctions": sold_auctions,
        "activeAuctions": stats.get("active_auctions", 0),
        "conversionRate": round(conversion_rate, 2),
        "averageBidsPerAuction": round(avg_bids, 2)
    }
