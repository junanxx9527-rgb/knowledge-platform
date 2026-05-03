from fastapi import FastAPI

app = FastAPI()

@app.get("/")
def 首页():
    return {"消息": "你好，世界"}
@app.get("/商品列表")
def 获取商品列表():
	return {"商品": ["Python模块", "算法模块", "数据库模块"]}
@app.get("/商品/{商品ID}")
def 获取商品(商品ID: int):
    return {"商品ID": 商品ID, "价格": 9.9}
@app.get("/搜索")
def 搜索(关键词: str):
    return {"搜索词": 关键词, "结果数量": 3}