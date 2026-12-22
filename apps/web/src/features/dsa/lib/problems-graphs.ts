import type { DsaProblem } from "./problem-types";

export const GRAPHS: DsaProblem[] = [
  {
    id: "number-of-islands", n: 200, title: "Number of Islands", difficulty: "medium", pattern: "Graphs", lists: ["blind75", "neetcode150"], viz: "number-of-islands",
    statement: "A grid of '1' (land) and '0' (water) is given. An island is a group of land cells connected horizontally or vertically. Count the islands.",
    examples: [["grid = [['1','1','0'],['1','1','0'],['0','0','1']]", "2"]],
    constraints: ["1 <= m, n <= 300"],
    hints: ["Each time you find unvisited land you have found a new island.", "Flood fill it (DFS or BFS) so its cells are not counted again."],
    approach: ["Scan every cell. On unvisited land increment the count and sink the whole island.", "Sinking means marking cells visited (or setting them to '0') while spreading to 4 neighbours."],
    insight: "Counting connected components in an implicit graph: cells are nodes, adjacency is the grid.",
    time: "O(m · n)", space: "O(m · n) recursion worst case",
    code: `def num_islands(grid):
    rows, cols = len(grid), len(grid[0])
    def sink(r, c):
        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':
            return
        grid[r][c] = '0'
        sink(r + 1, c); sink(r - 1, c); sink(r, c + 1); sink(r, c - 1)
    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == '1':
                count += 1
                sink(r, c)
    return count`,
    tests: [["num_islands([list('110'),list('110'),list('001')])", "2"], ["num_islands([list('11000'),list('11000'),list('00100'),list('00011')])", "3"], ["num_islands([list('0')])", "0"]],
    pitfalls: ["Deep recursion on big grids: use an explicit stack or BFS if the recursion limit is a concern.", "Modifying the input is fine in interviews; mention a visited set if it is not allowed."],
    followUps: ["Max Area of Island.", "Number of Distinct Islands.", "Union-Find solution (also handles online additions)."],
  },
  {
    id: "max-area-of-island", n: 695, title: "Max Area of Island", difficulty: "medium", pattern: "Graphs", lists: ["neetcode150"],
    statement: "Return the area (number of cells) of the largest island in a binary grid, or 0 if there is none.",
    examples: [["grid = [[1,1,0],[1,0,0],[0,0,1]]", "3"]],
    constraints: ["1 <= m, n <= 50"],
    hints: ["Same flood fill as Number of Islands, but return the size.", "Each DFS call returns 1 plus the sizes reached from its neighbours."],
    approach: ["Brute force: for every land cell run a fresh traversal, recounting shared cells (wasteful).", "Mark cells as visited when counted. For each unvisited land cell compute its island's area with DFS and keep the maximum."],
    insight: "The same traversal answers different questions depending on what each call returns.",
    time: "O(m · n)", space: "O(m · n)",
    code: `def max_area_of_island(grid):
    rows, cols = len(grid), len(grid[0])
    def area(r, c):
        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != 1:
            return 0
        grid[r][c] = 0
        return 1 + area(r + 1, c) + area(r - 1, c) + area(r, c + 1) + area(r, c - 1)
    return max(area(r, c) for r in range(rows) for c in range(cols))`,
    tests: [["max_area_of_island([[1,1,0],[1,0,0],[0,0,1]])", "3"], ["max_area_of_island([[0,0]])", "0"], ["max_area_of_island([[1,1,1],[0,1,0],[0,1,0]])", "5"]],
    pitfalls: ["Mark cells before recursing or you count them infinitely."],
    followUps: ["Island Perimeter.", "Making A Large Island."],
  },
  {
    id: "clone-graph", n: 133, title: "Clone Graph", difficulty: "medium", pattern: "Graphs", lists: ["blind75", "neetcode150"],
    setup: `class Node:
    def __init__(self, val=0, neighbors=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []`,
    statement: "Return a deep copy of a connected undirected graph given a reference to one node. Each node has a value and a list of neighbours.",
    examples: [["adjList = [[2,4],[1,3],[2,4],[1,3]]", "same shape, brand-new nodes"]],
    constraints: ["0 <= nodes <= 100", "Node values are unique 1..n"],
    hints: ["The graph can contain cycles, so you need to remember which nodes are already cloned.", "Map original node → clone."],
    approach: ["DFS or BFS from the start node.", "On visiting a node create its clone, store it in the map BEFORE visiting neighbours, then clone neighbours and link them."],
    insight: "A dictionary from original to copy serves as both the 'visited' set and the pointer-rewiring table.",
    time: "O(V + E)", space: "O(V)",
    code: `def clone_graph(node):
    if not node:
        return None
    copies = {}
    def dfs(n):
        if n in copies:
            return copies[n]
        copy = Node(n.val)
        copies[n] = copy                 # register first: breaks cycles
        for nb in n.neighbors:
            copy.neighbors.append(dfs(nb))
        return copy
    return dfs(node)`,
    tests: [["(lambda a,b,c:(a.neighbors.extend([b,c]),b.neighbors.extend([a,c]),c.neighbors.extend([a,b]),(lambda x:(x is not a,x.val,sorted(n.val for n in x.neighbors),all(n not in (a,b,c) for n in x.neighbors)))(clone_graph(a)))[-1])(Node(1),Node(2),Node(3))", "(True,1,[2,3],True)"], ["clone_graph(None)", "None"]],
    pitfalls: ["Store the clone before recursing into neighbours.", "Do not link to original nodes."],
    followUps: ["Copy List with Random Pointer.", "Deep copy of an N-ary tree."],
  },
  {
    id: "pacific-atlantic-water-flow", n: 417, title: "Pacific Atlantic Water Flow", difficulty: "medium", pattern: "Graphs", lists: ["blind75", "neetcode150"],
    statement: "Water flows from a cell to a neighbour with equal or lower height. The Pacific touches the top and left edges and the Atlantic the bottom and right edges. Return all cells from which water can reach both oceans.",
    examples: [["heights = [[1,2,2,3,5],[3,2,3,4,4],[2,4,5,3,1],[6,7,1,4,5],[5,1,1,2,4]]", "[[0,4],[1,3],[1,4],[2,2],[3,0],[3,1],[4,0]]"]],
    constraints: ["1 <= m, n <= 200"],
    hints: ["Flowing from every cell to the oceans is expensive.", "Reverse the direction: climb UP from each ocean's border."],
    approach: ["DFS/BFS from all Pacific border cells moving to neighbours with height >= current; same for the Atlantic.", "The answer is the intersection of the two reachable sets."],
    insight: "Reversing the search direction turns 'does each cell reach the sea' into two multi-source floods.",
    time: "O(m · n)", space: "O(m · n)",
    code: `def pacific_atlantic(heights):
    rows, cols = len(heights), len(heights[0])
    def flood(starts):
        seen = set(starts)
        stack = list(starts)
        while stack:
            r, c = stack.pop()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if (0 <= nr < rows and 0 <= nc < cols and (nr, nc) not in seen
                        and heights[nr][nc] >= heights[r][c]):
                    seen.add((nr, nc))
                    stack.append((nr, nc))
        return seen
    pacific = flood([(0, c) for c in range(cols)] + [(r, 0) for r in range(rows)])
    atlantic = flood([(rows - 1, c) for c in range(cols)] + [(r, cols - 1) for r in range(rows)])
    return sorted([r, c] for r, c in pacific & atlantic)`,
    tests: [["pacific_atlantic([[1,2,2,3,5],[3,2,3,4,4],[2,4,5,3,1],[6,7,1,4,5],[5,1,1,2,4]])", "[[0,4],[1,3],[1,4],[2,2],[3,0],[3,1],[4,0]]"], ["pacific_atlantic([[1]])", "[[0,0]]"]],
    pitfalls: ["When climbing from the ocean the condition flips to >=.", "Seed BOTH border edges for each ocean."],
    followUps: ["Surrounded Regions (same border-first idea).", "Walls and Gates (multi-source BFS)."],
  },
  {
    id: "surrounded-regions", n: 130, title: "Surrounded Regions", difficulty: "medium", pattern: "Graphs", lists: ["neetcode150"],
    statement: "In a board of 'X' and 'O', capture every region of 'O' that is completely surrounded by 'X' by flipping it to 'X'. A region touching the border is not captured.",
    examples: [["[['X','X','X','X'],['X','O','O','X'],['X','X','O','X'],['X','O','X','X']]", "[['X','X','X','X'],['X','X','X','X'],['X','X','X','X'],['X','O','X','X']]"]],
    constraints: ["1 <= m, n <= 200"],
    hints: ["Which 'O' cells can never be captured?", "Mark every O connected to the border as safe first."],
    approach: ["DFS from every border 'O', marking reachable cells with a temporary symbol.", "Then flip remaining 'O' to 'X' and restore the marked cells to 'O'."],
    insight: "Think in the complement: find what survives (border-connected), then everything else is captured.",
    time: "O(m · n)", space: "O(m · n)",
    code: `def solve(board):
    rows, cols = len(board), len(board[0])
    def mark(r, c):
        if r < 0 or c < 0 or r >= rows or c >= cols or board[r][c] != 'O':
            return
        board[r][c] = 'S'                       # safe
        mark(r + 1, c); mark(r - 1, c); mark(r, c + 1); mark(r, c - 1)
    for r in range(rows):
        for c in range(cols):
            if (r in (0, rows - 1) or c in (0, cols - 1)) and board[r][c] == 'O':
                mark(r, c)
    for r in range(rows):
        for c in range(cols):
            board[r][c] = 'O' if board[r][c] == 'S' else 'X'`,
    tests: [["(lambda b:(solve(b),[''.join(r) for r in b])[1])([list('XXXX'),list('XOOX'),list('XXOX'),list('XOXX')])", "['XXXX','XXXX','XXXX','XOXX']"], ["(lambda b:(solve(b),[''.join(r) for r in b])[1])([list('X')])", "['X']"]],
    pitfalls: ["Do not flip interior O's while still searching.", "Restore S back to O."],
    followUps: ["Number of Enclaves.", "Pacific Atlantic Water Flow."],
  },
  {
    id: "rotting-oranges", n: 994, title: "Rotting Oranges", difficulty: "medium", pattern: "Graphs", lists: ["neetcode150"], viz: "graph-bfs",
    statement: "A grid holds 0 (empty), 1 (fresh orange) and 2 (rotten orange). Each minute a rotten orange rots its 4-adjacent fresh neighbours. Return the minutes until no fresh orange remains, or -1 if impossible.",
    examples: [["grid = [[2,1,1],[1,1,0],[0,1,1]]", "4"], ["grid = [[2,1,1],[0,1,1],[1,0,1]]", "-1"]],
    constraints: ["1 <= m, n <= 10"],
    hints: ["All rotten oranges spread at the same time: multi-source BFS.", "BFS levels are minutes."],
    approach: ["Seed the queue with every rotten orange and count fresh ones.", "Process level by level; each level rots neighbours and increments the minute counter.", "If fresh > 0 at the end return -1."],
    insight: "Simultaneous spreading from several sources is exactly BFS started with all sources in the queue.",
    time: "O(m · n)", space: "O(m · n)",
    code: `from collections import deque

def oranges_rotting(grid):
    rows, cols = len(grid), len(grid[0])
    q, fresh = deque(), 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                q.append((r, c))
            elif grid[r][c] == 1:
                fresh += 1
    minutes = 0
    while q and fresh:
        for _ in range(len(q)):
            r, c = q.popleft()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                    grid[nr][nc] = 2
                    fresh -= 1
                    q.append((nr, nc))
        minutes += 1
    return minutes if fresh == 0 else -1`,
    tests: [["oranges_rotting([[2,1,1],[1,1,0],[0,1,1]])", "4"], ["oranges_rotting([[2,1,1],[0,1,1],[1,0,1]])", "-1"], ["oranges_rotting([[0,2]])", "0"], ["oranges_rotting([[0]])", "0"]],
    pitfalls: ["Stop when fresh hits 0 to avoid counting an extra minute.", "No fresh oranges at the start means 0 minutes."],
    followUps: ["01 Matrix (multi-source BFS).", "Walls and Gates."],
  },
  {
    id: "course-schedule", n: 207, title: "Course Schedule", difficulty: "medium", pattern: "Graphs", lists: ["blind75", "neetcode150"], viz: "topological-sort",
    statement: "There are numCourses courses. prerequisites[i] = [a, b] means you must take b before a. Decide whether all courses can be finished (i.e. the prerequisite graph has no cycle).",
    examples: [["numCourses = 2, prerequisites = [[1,0]]", "true"], ["numCourses = 2, prerequisites = [[1,0],[0,1]]", "false"]],
    constraints: ["1 <= numCourses <= 2000", "0 <= prerequisites.length <= 5000"],
    hints: ["A cycle makes it impossible.", "Kahn's algorithm: repeatedly remove courses with no remaining prerequisites."],
    approach: ["Build adjacency lists and in-degrees.", "Queue all in-degree-0 courses; pop one, decrement its dependents' in-degrees, enqueue new zeros.", "All courses processed ⇔ no cycle."],
    insight: "A topological order exists exactly when the directed graph is acyclic; Kahn's algorithm finds it or gets stuck on a cycle.",
    time: "O(V + E)", space: "O(V + E)",
    code: `from collections import deque, defaultdict

def can_finish(num_courses, prerequisites):
    graph = defaultdict(list)
    indeg = [0] * num_courses
    for a, b in prerequisites:
        graph[b].append(a)              # b -> a
        indeg[a] += 1
    q = deque(i for i in range(num_courses) if indeg[i] == 0)
    done = 0
    while q:
        node = q.popleft()
        done += 1
        for nxt in graph[node]:
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                q.append(nxt)
    return done == num_courses`,
    tests: [["can_finish(2,[[1,0]])", "True"], ["can_finish(2,[[1,0],[0,1]])", "False"], ["can_finish(1,[])", "True"], ["can_finish(4,[[1,0],[2,1],[3,2],[1,3]])", "False"]],
    pitfalls: ["Edge direction: prerequisite → course.", "Disconnected components still count: check all nodes."],
    followUps: ["Course Schedule II (return an order).", "Alien Dictionary.", "Build order for Terraform/Kubernetes dependencies (this is how real tools plan)."],
  },
  {
    id: "course-schedule-ii", n: 210, title: "Course Schedule II", difficulty: "medium", pattern: "Graphs", lists: ["neetcode150"],
    statement: "Return any valid order in which to take all courses given prerequisites, or an empty list if it is impossible.",
    examples: [["numCourses = 4, prerequisites = [[1,0],[2,0],[3,1],[3,2]]", "[0,1,2,3] or [0,2,1,3]"]],
    constraints: ["1 <= numCourses <= 2000"],
    hints: ["Same as Course Schedule, but record the order.", "If the order has fewer courses than numCourses there is a cycle."],
    approach: ["DFS post-order also works: reverse the finish order, and detect cycles with a 'visiting' state.", "Kahn's algorithm, appending each popped node to the order; if the order is shorter than numCourses a cycle exists."],
    insight: "A topological sort is the dependency-resolution algorithm behind build systems, package managers and Terraform plans.",
    time: "O(V + E)", space: "O(V + E)",
    code: `from collections import deque, defaultdict

def find_order(num_courses, prerequisites):
    graph = defaultdict(list)
    indeg = [0] * num_courses
    for a, b in prerequisites:
        graph[b].append(a)
        indeg[a] += 1
    q = deque(i for i in range(num_courses) if indeg[i] == 0)
    order = []
    while q:
        node = q.popleft()
        order.append(node)
        for nxt in graph[node]:
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                q.append(nxt)
    return order if len(order) == num_courses else []`,
    tests: [["find_order(4,[[1,0],[2,0],[3,1],[3,2]])", "[0,1,2,3]"], ["find_order(2,[[0,1],[1,0]])", "[]"], ["find_order(1,[])", "[0]"]],
    pitfalls: ["Several orders are valid; compare by validating dependencies in real tests.", "Return [] on a cycle, not a partial order."],
    followUps: ["Parallel Courses (levels = semesters).", "Sequence Reconstruction."],
  },
  {
    id: "redundant-connection", n: 684, title: "Redundant Connection", difficulty: "medium", pattern: "Graphs", lists: ["blind75", "neetcode150"], viz: "union-find",
    statement: "A tree with n nodes had one extra edge added, creating a cycle. Given the n edges, return the edge that can be removed so the graph is a tree again (the last one in the input if several qualify).",
    examples: [["edges = [[1,2],[1,3],[2,3]]", "[2,3]"], ["edges = [[1,2],[2,3],[3,4],[1,4],[1,5]]", "[1,4]"]],
    constraints: ["3 <= n <= 1000"],
    hints: ["Adding an edge between nodes that are already connected creates a cycle.", "Union-Find tells you whether two nodes are already connected."],
    approach: ["Process edges in order with Union-Find (path compression + union by size).", "The first edge whose endpoints share a root is the redundant one."],
    insight: "Union-Find answers 'are these two already in the same component?' in near O(1), perfect for incremental cycle detection.",
    time: "O(n · α(n))", space: "O(n)",
    code: `def find_redundant_connection(edges):
    parent = list(range(len(edges) + 1))
    size = [1] * (len(edges) + 1)
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]      # path halving
            x = parent[x]
        return x
    for a, b in edges:
        ra, rb = find(a), find(b)
        if ra == rb:
            return [a, b]                      # already connected: cycle
        if size[ra] < size[rb]:
            ra, rb = rb, ra
        parent[rb] = ra
        size[ra] += size[rb]
    return []`,
    tests: [["find_redundant_connection([[1,2],[1,3],[2,3]])", "[2,3]"], ["find_redundant_connection([[1,2],[2,3],[3,4],[1,4],[1,5]])", "[1,4]"]],
    pitfalls: ["Nodes are 1-indexed: allocate n + 1 slots.", "Without path compression and union by size worst-case becomes O(n)."],
    followUps: ["Number of Connected Components.", "Graph Valid Tree.", "Accounts Merge."],
  },
  {
    id: "number-of-provinces", n: 547, title: "Number of Provinces", difficulty: "medium", pattern: "Graphs", lists: ["classic"],
    statement: "An n×n matrix isConnected[i][j] = 1 means city i and j are directly connected. A province is a group of directly or indirectly connected cities. Return the number of provinces.",
    examples: [["isConnected = [[1,1,0],[1,1,0],[0,0,1]]", "2"]],
    constraints: ["1 <= n <= 200"],
    hints: ["It is connected-components counting on an adjacency matrix.", "DFS from each unvisited city."],
    approach: ["Union-Find: union every connected pair and count the roots.", "Or DFS: for every unvisited city start a traversal over its matrix row and mark everything reachable; count how many starts you needed."],
    insight: "Number of components = number of times you need to start a fresh traversal.",
    time: "O(n²)", space: "O(n)",
    code: `def find_circle_num(is_connected):
    n = len(is_connected)
    seen = [False] * n
    def dfs(i):
        seen[i] = True
        for j in range(n):
            if is_connected[i][j] and not seen[j]:
                dfs(j)
    provinces = 0
    for i in range(n):
        if not seen[i]:
            provinces += 1
            dfs(i)
    return provinces`,
    tests: [["find_circle_num([[1,1,0],[1,1,0],[0,0,1]])", "2"], ["find_circle_num([[1,0,0],[0,1,0],[0,0,1]])", "3"], ["find_circle_num([[1]])", "1"]],
    pitfalls: ["Matrix is symmetric with ones on the diagonal; do not treat self-loops as edges to follow."],
    followUps: ["Number of Connected Components in an Undirected Graph.", "Accounts Merge."],
  },
  {
    id: "word-ladder", n: 127, title: "Word Ladder", difficulty: "hard", pattern: "Graphs", lists: ["blind75", "neetcode150"],
    statement: "Transform beginWord into endWord changing one letter at a time, where every intermediate word must be in wordList. Return the number of words in the shortest sequence, or 0 if none exists.",
    examples: [["beginWord = 'hit', endWord = 'cog', wordList = ['hot','dot','dog','lot','log','cog']", "5", "hit → hot → dot → dog → cog."]],
    constraints: ["1 <= beginWord.length <= 10", "1 <= wordList.length <= 5000"],
    hints: ["Words are nodes; an edge joins words that differ by one letter.", "Shortest path in an unweighted graph is BFS."],
    approach: ["Build wildcard buckets: 'h*t' → [hot, hit...]; neighbours of a word are the other words in its buckets.", "BFS from beginWord counting levels until endWord is reached."],
    insight: "Wildcard patterns group neighbours so you never compare every pair of words (which would be O(n² · L)).",
    time: "O(n · L²)", space: "O(n · L²)",
    code: `from collections import deque, defaultdict

def ladder_length(begin, end, word_list):
    words = set(word_list)
    if end not in words:
        return 0
    buckets = defaultdict(list)
    for w in words | {begin}:
        for i in range(len(w)):
            buckets[w[:i] + '*' + w[i + 1:]].append(w)
    q, seen = deque([(begin, 1)]), {begin}
    while q:
        word, steps = q.popleft()
        if word == end:
            return steps
        for i in range(len(word)):
            for nb in buckets[word[:i] + '*' + word[i + 1:]]:
                if nb not in seen:
                    seen.add(nb)
                    q.append((nb, steps + 1))
    return 0`,
    tests: [["ladder_length('hit','cog',['hot','dot','dog','lot','log','cog'])", "5"], ["ladder_length('hit','cog',['hot','dot','dog','lot','log'])", "0"], ["ladder_length('a','c',['a','b','c'])", "2"]],
    pitfalls: ["Count words, not edges, in the answer.", "If endWord is missing return 0 immediately."],
    followUps: ["Word Ladder II (all shortest paths).", "Bidirectional BFS for speed.", "Minimum Genetic Mutation."],
  },
  {
    id: "is-graph-bipartite", n: 785, title: "Is Graph Bipartite?", difficulty: "medium", pattern: "Graphs", lists: ["classic"],
    statement: "An undirected graph is bipartite if its nodes can be split into two sets so every edge connects nodes from different sets. Decide whether it is.",
    examples: [["graph = [[1,3],[0,2],[1,3],[0,2]]", "true"], ["graph = [[1,2,3],[0,2],[0,1,3],[0,2]]", "false"]],
    constraints: ["1 <= n <= 100"],
    hints: ["Try to 2-colour the graph.", "If an edge joins two nodes of the same colour it is not bipartite."],
    approach: ["BFS/DFS from every uncoloured node, giving neighbours the opposite colour.", "A neighbour already coloured the same as the current node means failure."],
    insight: "Bipartite ⇔ no odd-length cycle ⇔ the graph is 2-colourable.",
    time: "O(V + E)", space: "O(V)",
    code: `from collections import deque

def is_bipartite(graph):
    color = [-1] * len(graph)
    for start in range(len(graph)):
        if color[start] != -1:
            continue
        color[start] = 0
        q = deque([start])
        while q:
            node = q.popleft()
            for nb in graph[node]:
                if color[nb] == -1:
                    color[nb] = 1 - color[node]
                    q.append(nb)
                elif color[nb] == color[node]:
                    return False
    return True`,
    tests: [["is_bipartite([[1,3],[0,2],[1,3],[0,2]])", "True"], ["is_bipartite([[1,2,3],[0,2],[0,1,3],[0,2]])", "False"], ["is_bipartite([[],[]])", "True"]],
    pitfalls: ["The graph may be disconnected: start from every uncoloured node."],
    followUps: ["Possible Bipartition.", "Graph colouring in scheduling problems."],
  },
];

export const ADVANCED_GRAPHS: DsaProblem[] = [
  {
    id: "network-delay-time", n: 743, title: "Network Delay Time", difficulty: "medium", pattern: "Advanced Graphs", lists: ["neetcode150"], viz: "dijkstra",
    statement: "A directed weighted graph models signal travel times. A signal is sent from node k. Return the minimum time for all n nodes to receive it, or -1 if some node is unreachable.",
    examples: [["times = [[2,1,1],[2,3,1],[3,4,1]], n = 4, k = 2", "2"]],
    constraints: ["1 <= k <= n <= 100", "Edge weights are non-negative"],
    hints: ["Shortest paths from one source with non-negative weights: Dijkstra.", "The answer is the largest shortest-path distance."],
    approach: ["Min-heap of (distance, node). Pop the closest unfinalised node, relax its outgoing edges.", "If fewer than n nodes were finalised return -1; else return the maximum distance."],
    insight: "Dijkstra always finalises the closest unvisited node: once popped, its distance can never improve (given non-negative weights).",
    time: "O(E log V)", space: "O(V + E)",
    code: `import heapq
from collections import defaultdict

def network_delay_time(times, n, k):
    graph = defaultdict(list)
    for u, v, w in times:
        graph[u].append((v, w))
    dist = {}
    heap = [(0, k)]
    while heap:
        d, node = heapq.heappop(heap)
        if node in dist:
            continue                     # stale entry
        dist[node] = d
        for nxt, w in graph[node]:
            if nxt not in dist:
                heapq.heappush(heap, (d + w, nxt))
    return max(dist.values()) if len(dist) == n else -1`,
    tests: [["network_delay_time([[2,1,1],[2,3,1],[3,4,1]],4,2)", "2"], ["network_delay_time([[1,2,1]],2,1)", "1"], ["network_delay_time([[1,2,1]],2,2)", "-1"]],
    pitfalls: ["Dijkstra breaks with negative weights (use Bellman-Ford).", "Skip stale heap entries when popping."],
    followUps: ["Cheapest Flights Within K Stops.", "Path with Minimum Effort.", "Service latency routing / traceroute modelling."],
  },
  {
    id: "cheapest-flights-within-k-stops", n: 787, title: "Cheapest Flights Within K Stops", difficulty: "medium", pattern: "Advanced Graphs", lists: ["neetcode150"],
    statement: "Given flights [from, to, price], find the cheapest price from src to dst with at most k stops (so at most k + 1 flights). Return -1 if impossible.",
    examples: [["n = 4, flights = [[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]], src = 0, dst = 3, k = 1", "700"]],
    constraints: ["1 <= n <= 100", "0 <= k < n"],
    hints: ["Plain Dijkstra ignores the stop limit.", "Bellman-Ford with exactly k + 1 rounds respects it."],
    approach: ["Keep prices[] initialised to infinity except src = 0.", "Repeat k + 1 times: copy prices, then relax every edge using the OLD prices so each round adds at most one flight."],
    insight: "Bellman-Ford rounds correspond to the number of edges used, so limiting rounds limits stops.",
    time: "O(k · E)", space: "O(n)",
    code: `def find_cheapest_price(n, flights, src, dst, k):
    INF = float('inf')
    prices = [INF] * n
    prices[src] = 0
    for _ in range(k + 1):
        nxt = prices[:]                      # relax from the previous round only
        for u, v, w in flights:
            if prices[u] + w < nxt[v]:
                nxt[v] = prices[u] + w
        prices = nxt
    return -1 if prices[dst] == INF else prices[dst]`,
    tests: [["find_cheapest_price(4,[[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]],0,3,1)", "700"], ["find_cheapest_price(3,[[0,1,100],[1,2,100],[0,2,500]],0,2,1)", "200"], ["find_cheapest_price(3,[[0,1,100],[1,2,100],[0,2,500]],0,2,0)", "500"]],
    pitfalls: ["Relax from a copy; otherwise one round can chain several flights.", "k stops = k + 1 edges."],
    followUps: ["Network Delay Time.", "Shortest path with at most K edges."],
  },
  {
    id: "min-cost-to-connect-all-points", n: 1584, title: "Min Cost to Connect All Points", difficulty: "medium", pattern: "Advanced Graphs", lists: ["neetcode150"],
    statement: "Given points on a plane, the cost to connect two is their Manhattan distance. Return the minimum total cost to connect all points (every pair reachable).",
    examples: [["points = [[0,0],[2,2],[3,10],[5,2],[7,0]]", "20"]],
    constraints: ["1 <= n <= 1000"],
    hints: ["Connecting everything at minimum cost is a minimum spanning tree.", "Prim's algorithm with a heap, or Kruskal's with Union-Find."],
    approach: ["Prim: start from point 0; repeatedly add the cheapest edge connecting the tree to a new point.", "On a dense graph the O(n²) array version beats a heap."],
    insight: "An MST greedily adds the cheapest edge that grows the connected set without forming a cycle.",
    time: "O(n²)", space: "O(n)",
    code: `def min_cost_connect_points(points):
    n = len(points)
    INF = float('inf')
    dist = [INF] * n          # cheapest known edge from the tree to each point
    in_tree = [False] * n
    dist[0] = 0
    total = 0
    for _ in range(n):
        u = min((i for i in range(n) if not in_tree[i]), key=lambda i: dist[i])
        in_tree[u] = True
        total += dist[u]
        for v in range(n):
            if not in_tree[v]:
                d = abs(points[u][0] - points[v][0]) + abs(points[u][1] - points[v][1])
                if d < dist[v]:
                    dist[v] = d
    return total`,
    tests: [["min_cost_connect_points([[0,0],[2,2],[3,10],[5,2],[7,0]])", "20"], ["min_cost_connect_points([[3,12],[-2,5],[-4,1]])", "18"], ["min_cost_connect_points([[0,0]])", "0"]],
    pitfalls: ["Manhattan distance: |dx| + |dy|.", "Kruskal needs all n² edges sorted: fine for n = 1000 but heavier."],
    followUps: ["Optimize Water Distribution in a Village.", "Connecting Cities With Minimum Cost."],
  },
  {
    id: "swim-in-rising-water", n: 778, title: "Swim in Rising Water", difficulty: "hard", pattern: "Advanced Graphs", lists: ["neetcode150"],
    statement: "grid[r][c] is the elevation. At time t you may swim to any adjacent cell with elevation <= t. Starting at (0,0) at time 0, return the least time to reach (n−1, n−1).",
    examples: [["grid = [[0,2],[1,3]]", "3"]],
    constraints: ["1 <= n <= 50", "Elevations are a permutation of 0..n²−1"],
    hints: ["The cost of a path is the maximum elevation along it.", "Dijkstra where the 'distance' is the max instead of the sum."],
    approach: ["Min-heap of (max elevation so far, r, c). Pop, then push neighbours with max(current, neighbour elevation).", "First time the target pops, that value is the answer."],
    insight: "Dijkstra works for any monotone path-cost function, not just sums: here the 'bottleneck'.",
    time: "O(n² log n)", space: "O(n²)",
    code: `import heapq

def swim_in_water(grid):
    n = len(grid)
    heap = [(grid[0][0], 0, 0)]
    seen = {(0, 0)}
    while heap:
        t, r, c = heapq.heappop(heap)
        if (r, c) == (n - 1, n - 1):
            return t
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < n and 0 <= nc < n and (nr, nc) not in seen:
                seen.add((nr, nc))
                heapq.heappush(heap, (max(t, grid[nr][nc]), nr, nc))`,
    tests: [["swim_in_water([[0,2],[1,3]])", "3"], ["swim_in_water([[0,1,2,3,4],[24,23,22,21,5],[12,13,14,15,16],[11,17,18,19,20],[10,9,8,7,6]])", "16"], ["swim_in_water([[0]])", "0"]],
    pitfalls: ["Mark seen on push (safe here because cost is bottleneck-monotone).", "Binary search + BFS is an alternative."],
    followUps: ["Path With Minimum Effort.", "Minimum Bottleneck Path."],
  },
  {
    id: "reconstruct-itinerary", n: 332, title: "Reconstruct Itinerary", difficulty: "hard", pattern: "Advanced Graphs", lists: ["neetcode150"],
    statement: "Given airline tickets [from, to], reconstruct the itinerary that starts at 'JFK', uses every ticket exactly once, and is lexicographically smallest among valid answers.",
    examples: [["tickets = [['MUC','LHR'],['JFK','MUC'],['SFO','SJC'],['LHR','SFO']]", "['JFK','MUC','LHR','SFO','SJC']"]],
    constraints: ["1 <= tickets.length <= 300", "A valid itinerary exists"],
    hints: ["Using every edge once is an Eulerian path.", "Hierholzer's algorithm: DFS using edges in sorted order and append nodes after exploring them, then reverse."],
    approach: ["Build adjacency lists with destinations sorted in reverse so pop() gives the smallest.", "dfs(node): while node has unused tickets, dfs(next); then append node to the route. Reverse the route."],
    insight: "Hierholzer's algorithm builds an Eulerian path by splicing cycles: a node is added only after all its outgoing edges are used.",
    time: "O(E log E)", space: "O(E)",
    code: `from collections import defaultdict

def find_itinerary(tickets):
    graph = defaultdict(list)
    for a, b in sorted(tickets, reverse=True):     # reverse so pop() is the smallest
        graph[a].append(b)
    route = []
    def dfs(node):
        while graph[node]:
            dfs(graph[node].pop())
        route.append(node)
    dfs('JFK')
    return route[::-1]`,
    tests: [["find_itinerary([['MUC','LHR'],['JFK','MUC'],['SFO','SJC'],['LHR','SFO']])", "['JFK','MUC','LHR','SFO','SJC']"], ["find_itinerary([['JFK','SFO'],['JFK','ATL'],['SFO','ATL'],['ATL','JFK'],['ATL','SFO']])", "['JFK','ATL','JFK','SFO','ATL','SFO']"]],
    pitfalls: ["Append the node AFTER the loop, then reverse; appending before gives wrong order.", "Plain greedy DFS can get stuck at a dead end."],
    followUps: ["Valid Arrangement of Pairs.", "Cracking the Safe."],
  },
  {
    id: "alien-dictionary", n: 269, title: "Alien Dictionary", difficulty: "hard", pattern: "Advanced Graphs", lists: ["blind75", "neetcode150"],
    statement: "Words are sorted lexicographically according to an unknown alphabet. Derive a valid ordering of the letters, or return '' if the input is inconsistent.",
    examples: [["words = ['wrt','wrf','er','ett','rftt']", "'wertf'"], ["words = ['z','x','z']", "''"]],
    constraints: ["1 <= words.length <= 100", "Lowercase letters"],
    hints: ["Comparing two adjacent words reveals at most one ordering constraint: the first differing letter.", "Constraints form a directed graph: topologically sort it."],
    approach: ["For each adjacent pair find the first differing characters a, b and add edge a → b. If one word is a longer prefix of the next (e.g. 'abc' before 'ab') the input is invalid.", "Run Kahn's algorithm over all letters; if not all letters are output there is a cycle."],
    insight: "Hidden orderings become edges; a topological sort of those edges is the alphabet.",
    time: "O(total characters)", space: "O(1) for 26 letters",
    code: `from collections import deque, defaultdict

def alien_order(words):
    graph = {ch: set() for w in words for ch in w}
    indeg = {ch: 0 for ch in graph}
    for a, b in zip(words, words[1:]):
        if len(a) > len(b) and a.startswith(b):
            return ''                              # invalid prefix order
        for x, y in zip(a, b):
            if x != y:
                if y not in graph[x]:
                    graph[x].add(y)
                    indeg[y] += 1
                break
    q = deque(sorted(c for c in indeg if indeg[c] == 0))
    out = []
    while q:
        c = q.popleft()
        out.append(c)
        for nxt in sorted(graph[c]):
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                q.append(nxt)
    return ''.join(out) if len(out) == len(graph) else ''`,
    tests: [["alien_order(['wrt','wrf','er','ett','rftt'])", "'wertf'"], ["alien_order(['z','x'])", "'zx'"], ["alien_order(['z','x','z'])", "''"], ["alien_order(['abc','ab'])", "''"]],
    pitfalls: ["Include letters that appear in no constraint.", "Do not count the same edge twice in the in-degree."],
    followUps: ["Course Schedule II.", "Sequence Reconstruction."],
  },
];
